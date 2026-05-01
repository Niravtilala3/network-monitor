from fastapi import FastAPI, Depends, HTTPException, BackgroundTasks
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session
from typing import List
import socket
import os


from . import models, schemas, database, scanner, summarizer

models.Base.metadata.create_all(bind=database.engine)

app = FastAPI(title="NetScan API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.post("/api/scans", response_model=schemas.ScanJobResponse)
def create_scan(scan_in: schemas.ScanJobCreate, background_tasks: BackgroundTasks, db: Session = Depends(database.get_db)):
    db_scan = models.ScanJob(
        target=scan_in.target, 
        scan_type=scan_in.scan_type, 
        custom_params=scan_in.custom_params,
        status="running"
    )
    db.add(db_scan)
    db.commit()
    db.refresh(db_scan)
    
    background_tasks.add_task(
        scanner.run_nmap_scan, 
        db_scan.id, 
        db_scan.target, 
        db_scan.scan_type, 
        db_scan.custom_params
    )
    return db_scan


@app.get("/api/network/range")
def get_network_range():
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(("8.8.8.8", 80))
        local_ip = s.getsockname()[0]
        s.close()
        
        if local_ip:
            octets = local_ip.split('.')
            if len(octets) == 4:
                return {"range": f"{octets[0]}.{octets[1]}.{octets[2]}.0/24", "local_ip": local_ip}
                
        return {"range": "192.168.1.0/24", "local_ip": "127.0.0.1"}
    except Exception as e:
        return {"range": "192.168.1.0/24", "local_ip": "127.0.0.1", "error": str(e)}

@app.get("/api/scans", response_model=List[schemas.ScanJobResponse])

def get_scans(db: Session = Depends(database.get_db)):
    scans = db.query(models.ScanJob).order_by(models.ScanJob.started_at.desc()).all()
    return scans

@app.get("/api/polling/jobs", response_model=List[schemas.ScanJobResponse])
def get_polling_jobs(db: Session = Depends(database.get_db)):
    scans = db.query(models.ScanJob).order_by(models.ScanJob.started_at.desc()).all()
    return scans


from . import models, schemas, database, scanner, summarizer, vulnerability_intel

import logging
logging.basicConfig(level=logging.INFO)

@app.get("/api/scans/{scan_id}", response_model=schemas.ScanJobResponse)
def get_scan(scan_id: int, db: Session = Depends(database.get_db)):
    scan = db.query(models.ScanJob).filter(models.ScanJob.id == scan_id).first()
    if not scan:
        raise HTTPException(status_code=404, detail="Scan not found")
    
    # Convert to dict for enrichment (SQLAlchemy objects don't support dynamic fields well for Pydantic)
    scan_data = schemas.ScanJobResponse.from_orm(scan).dict()
    
    # Enrichment: Calculate CVEs on the fly for the response
    for host in scan_data["hosts"]:
        host_cves = []
        for port in host["ports"]:
            cves = vulnerability_intel.lookup_cves(port["service"], port["version"])
            port["cve_intel"] = cves
            host_cves.extend(cves)
        host["cve_intel"] = host_cves
            
    return scan_data

@app.get("/api/stats")
def get_stats(db: Session = Depends(database.get_db)):
    total_scans = db.query(models.ScanJob).count()
    total_hosts = db.query(models.Host).count()
    total_ports = db.query(models.Port).filter(models.Port.state == "open").count()
    total_vulns = db.query(models.Vulnerability).count()
    return {
        "scans": total_scans,
        "hosts": total_hosts,
        "open_ports": total_ports,
        "vulnerabilities": total_vulns
    }

@app.get("/api/scans/{scan_id}/summary")
def get_scan_summary(scan_id: int, regenerate: bool = False, db: Session = Depends(database.get_db)):
    scan = db.query(models.ScanJob).filter(models.ScanJob.id == scan_id).first()
    if not scan:
        raise HTTPException(status_code=404, detail="Scan not found")
    
    # Check if we already have a summary and not forced to regenerate
    if scan.ai_summary and not regenerate:
        return {"summary": scan.ai_summary}
    
    # Use the Pydantic schema for robust serialization
    scan_data = schemas.ScanJobResponse.from_orm(scan).dict()
    
    # Ensure tactical enrichment is applied
    scan_data = vulnerability_intel.enrich_scan_with_cves(scan_data)
    
    briefing = summarizer.generate_scan_summary(scan_data)
    
    # Persist the summary
    if briefing and "[ ERROR ]" not in briefing and "[ AI_INTELLIGENCE_FAILURE ]" not in briefing:
        scan.ai_summary = briefing
        db.commit()
        
    return {"summary": briefing}

@app.get("/api/scans/{scan_id}/logs")
def get_scan_logs(scan_id: int):
    log_file = f"scan_{scan_id}.log"
    if os.path.exists(log_file):
        with open(log_file, "r") as f:
            return {"logs": f.read()}
    
    # Fallback to DB if file doesn't exist yet
    return {"logs": "// [SYSTEM]: WAITING_FOR_LOG_INITIALIZATION..."}

@app.put("/api/hosts/{host_id}/flag")
def update_host_flag(host_id: int, update: schemas.NodeFlagUpdate, db: Session = Depends(database.get_db)):
    host = db.query(models.Host).filter(models.Host.id == host_id).first()
    if not host:
        raise HTTPException(status_code=404, detail="Host not found")
    if update.notes is not None:
        host.notes = update.notes
    if update.security_flag is not None:
        host.security_flag = update.security_flag
    db.commit()
    return {"status": "updated"}

@app.put("/api/ports/{port_id}/flag")
def update_port_flag(port_id: int, update: schemas.NodeFlagUpdate, db: Session = Depends(database.get_db)):
    port = db.query(models.Port).filter(models.Port.id == port_id).first()
    if not port:
        raise HTTPException(status_code=404, detail="Port not found")
    if update.notes is not None:
        port.notes = update.notes
    if update.security_flag is not None:
        port.security_flag = update.security_flag
    db.commit()
    return {"status": "updated"}
