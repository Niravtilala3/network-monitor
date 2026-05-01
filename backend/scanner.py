import nmap
import json
import os
import re
from datetime import datetime
from sqlalchemy.orm import Session
from . import models, database, vulnerability_intel
import requests

def get_geolocation(ip):
    """
    Retrieves geolocation data for a public IP address.
    """
    try:
        if ip.startswith(('127.', '192.168.', '10.', '172.16.', '172.31.')):
            return None
        response = requests.get(f"http://ip-api.com/json/{ip}", timeout=5)
        if response.status_code == 200:
            return response.json()
    except:
        pass
    return None

def parse_cvss(output):
    """
    Extracts CVSS score from Nmap script output.
    """
    match = re.search(r'CVSS[:\s]+(\d+\.\d+)', output, re.IGNORECASE)
    if match:
        return float(match.group(1))
    return 0.0

def cvss_to_severity(score):
    if score >= 9.0: return "critical"
    if score >= 7.0: return "high"
    if score >= 4.0: return "medium"
    if score > 0: return "low"
    return "unknown"

def is_noisy_vulnerability(output):
    """
    Filters out inconclusive or noisy Nmap script results.
    """
    noise_patterns = [
        r"might not be vulnerable",
        r"failed to receive bytes",
        r"did not work",
        r"could not negotiate",
        r"installation was not found",
        r"couldn't find any",
        r"NOT VULNERABLE"
    ]
    for pattern in noise_patterns:
        if re.search(pattern, output, re.IGNORECASE):
            return True
    return False

def run_nmap_scan(scan_id: int, target: str, scan_type: str = "quick", custom_params: str = None):
    """
    Executes an Nmap scan and persists every 'up' host to the database.
    """
    db = database.SessionLocal()
    try:
        scan_job = db.query(models.ScanJob).filter(models.ScanJob.id == scan_id).first()
        if not scan_job:
            return

        nm = nmap.PortScanner()
        
        import subprocess
        
        # Determine scan arguments
        if custom_params:
            nmap_args = custom_params
        elif scan_type == "full":
            nmap_args = "-sV -sC -A -T4"
        elif scan_type == "vuln":
            nmap_args = "-sV --script=vuln"
        else:
            # Default to a robust but fast scan
            nmap_args = "-sV -T4"

        # Files for tracking
        xml_file = f"scan_{scan_id}.xml"
        log_file = f"scan_{scan_id}.log"
        
        # Build command
        cmd = f"nmap {nmap_args} -oX {xml_file} {target}"
        print(f"[NetScan] Starting streaming scan {scan_id}: {cmd}")
        
        # Stream logs in real-time
        with open(log_file, "w", encoding="utf-8", errors="replace") as f:
            f.write(f"// [SYSTEM]: INITIALIZING NMAP ENGINE FOR {target}...\n")
            f.write(f"// [COMMAND]: {cmd}\n\n")
            f.flush()
            
            process = subprocess.Popen(
                cmd, 
                shell=True, 
                stdout=subprocess.PIPE, 
                stderr=subprocess.STDOUT,
                text=True,
                universal_newlines=True
            )
            
            if process.stdout:
                for line in process.stdout:
                    # Line is already str due to text=True
                    f.write(line)
                    f.flush()
                    print(line.strip())
                
            process.wait()

        # Parse results from XML
        if os.path.exists(xml_file):
            with open(xml_file, "r", encoding="utf-8", errors="replace") as xf:
                xml_content = xf.read()
                nm.analyse_nmap_xml_scan(nmap_xml_output=xml_content)
            try:
                os.remove(xml_file)
            except:
                pass
        else:
            raise Exception("Nmap failed to generate XML output. Check logs.")

        # Update summary stats
        stats = nm.scanstats()
        total_up = int(stats.get("uphosts", 0))
        scan_job.total_hosts_up = total_up
        db.commit()

        discovered_hosts = nm.all_hosts()
        print(f"[NetScan] Scan {scan_id} finished. Found {len(discovered_hosts)} hosts.")

        # Iterate through every host Nmap identified
        for host in discovered_hosts:
            hi = nm[host]
            
            # Skip if host is not actually up (extra safety)
            if hi.state() != "up":
                continue

            # OS Match
            os_hint = ""
            if "osmatch" in hi:
                for om in hi["osmatch"]:
                    os_hint = om.get("name", "")
                    break

            mac = hi.get("addresses", {}).get("mac", "")
            vendor = (hi.get("vendor") or {}).get(mac, "")

            # Geolocation for public IPs
            geo = get_geolocation(host)
            
            db_host = models.Host(
                scan_id=scan_id,
                ip_address=host,
                hostname=hi.hostname(),
                os_hint=os_hint,
                mac_address=mac,
                vendor=vendor,
                latitude=geo.get("lat") if geo else None,
                longitude=geo.get("lon") if geo else None,
                country=geo.get("country") if geo else None,
                city=geo.get("city") if geo else None,
                organization=geo.get("org") if geo else None
            )
            db.add(db_host)
            db.flush() # Get the ID for children

            vulns = []
            
            # 1. Parse Host Scripts
            for entry in hi.get("hostscript", []):
                output = entry.get("output", "")
                cves = re.findall(r'CVE-\d{4}-\d+', output, re.IGNORECASE)
                cvss = parse_cvss(output)
                sev = cvss_to_severity(cvss)
                if cves:
                    for cve in set(cves):
                        if not is_noisy_vulnerability(output):
                            vulns.append({"cve": cve, "sev": sev, "cvss": cvss, "desc": output[:500]})

            # 2. Parse Ports & Port Scripts
            for proto in hi.all_protocols():
                ports = sorted(hi[proto].keys())
                for port in ports:
                    pd = hi[proto][port]
                    ver = f"{pd.get('product', '')} {pd.get('version', '')}".strip()

                    db_port = models.Port(
                        host_id=db_host.id,
                        port_number=int(port),
                        protocol=proto.upper(),
                        state=pd.get("state", "unknown"),
                        service=pd.get("name", "unknown"),
                        version=ver
                    )
                    db.add(db_port)

                    # Scripts
                    for sname, sout in pd.get("script", {}).items():
                        cves = re.findall(r'CVE-\d{4}-\d+', sout, re.IGNORECASE)
                        cvss = parse_cvss(sout)
                        sev = cvss_to_severity(cvss)
                        if cves:
                            for cve in set(cves):
                                if not is_noisy_vulnerability(sout):
                                    vulns.append({"cve": cve, "sev": sev, "cvss": cvss, "desc": sout[:500]})
                        elif ("vulnerable" in sout.lower() or "exploit" in sout.lower()) and not is_noisy_vulnerability(sout):
                            vulns.append({"cve": f"SCRIPT-{sname[:20].upper()}", "sev": sev if sev != "unknown" else "medium", "cvss": cvss, "desc": sout[:500]})

            # 3. Persist Vulns & Calculate Risk Score
            seen_cves = set()
            risk_score = 10 # Base score for being alive
            if os_hint: risk_score += 5

            for v in vulns:
                if v["cve"] not in seen_cves:
                    seen_cves.add(v["cve"])
                    db_vuln = models.Vulnerability(
                        host_id=db_host.id,
                        cve_id=v["cve"],
                        severity=v["sev"],
                        cvss_score=v["cvss"],
                        description=v["desc"]
                    )
                    db.add(db_vuln)
                    if v["sev"] == "critical": risk_score += 40
                    elif v["sev"] == "high": risk_score += 20
                    elif v["sev"] == "medium": risk_score += 10
                    elif v["sev"] == "low": risk_score += 5

            db_host.risk_score = min(risk_score, 100)
            
            # Commit EACH host to ensure partial data persists even if scan is interrupted
            db.commit()

        scan_job.status = "completed"
        scan_job.completed_at = datetime.utcnow()
        db.commit()

    except Exception as e:
        print(f"[NetScan] Fatal error during scan persistence: {e}")
        db.rollback()
        scan_job = db.query(models.ScanJob).filter(models.ScanJob.id == scan_id).first()
        if scan_job:
            scan_job.status = "failed"
            scan_job.error_message = str(e)
            db.commit()
    finally:
        db.close()
