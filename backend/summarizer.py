import os
import json
import google.generativeai as genai
from dotenv import load_dotenv

# Load environment variables
load_dotenv()

GEMINI_API_KEY = os.environ.get("GEMINI_API_KEY")

def generate_scan_summary(scan_data: dict):
    """
    Generates a high-fidelity tactical intelligence report using Gemini.
    Provides detailed breakdowns of hosts, services, and vulnerabilities.
    """
    if not GEMINI_API_KEY:
        return "[ ERROR ] GEMINI_API_KEY not configured in backend/.env."

    # Attempt to read raw nmap log for maximum fidelity
    raw_log = ""
    log_file = f"scan_{scan_data.get('id')}.log"
    if os.path.exists(log_file):
        try:
            with open(log_file, "r") as f:
                raw_log = f.read()[:20000] # Increased limit for large network analysis
        except:
            pass

    # Prepare high-fidelity dual-context payload
    hosts = scan_data.get("hosts", [])
    payload = {
        "raw_nmap_data": raw_log,
        "total_hosts_up": scan_data.get("total_hosts_up", 0),
        "structured_data": {
            "target": scan_data.get("target"),
            "hosts": [
                {
                    "ip": h.get("ip_address"),
                    "hostname": h.get("hostname"),
                    "os": h.get("os_hint"),
                    "risk_score": h.get("risk_score"),
                    "ports": [
                        {"port": p.get("port_number"), "service": p.get("service"), "version": p.get("version")}
                        for p in h.get("ports", [])
                    ],
                    "vulnerabilities": h.get("vulnerabilities", [])
                }
                for h in hosts[:50]
            ]
        }
    }

    system_prompt = """
You are a Senior Penetration Tester generating a universal, evidence-based security report from network scan data (e.g., Nmap).
Your output must be accurate, complete, deterministic, and defensible across ANY network environment.

---

🔒 CORE PRINCIPLES:
* Accuracy over completeness
* Every statement MUST be supported by scan data
* No assumptions about roles, data, or architecture
* Output must be consistent and reproducible

---

🚫 STRICT PROHIBITIONS:
You MUST NOT:
* Assume system roles (e.g., domain controller, KDC, production server)
* Assume data sensitivity (e.g., "customer data", "critical database")
* Mention specific attack techniques unless explicitly proven
* Treat "LIKELY VULNERABLE" as confirmed
* Include failed or inconclusive scan results
* Invent or guess service types when not identified

---

📊 HOST COUNT RULE:
* Use "total_hosts_up" if provided
* Otherwise count unique hosts from input data
* Do NOT estimate or approximate

---

📊 SERVICE CLASSIFICATION RULES:
* Port 22 → SSH service
* Port 80/443/8000/8080 → Web service (include framework ONLY if explicitly identified)
* Port 139/445 → SMB service
* Port 3306 → MySQL service
* Port 5900 → VNC remote access service
* Port 88 → Kerberos authentication service
* Port 5000 → RTSP / AirPlay service (MANDATORY LABEL)
* Other ports:
  → Use banner-based identification
  → If unknown: "network service on port X (unidentified)"

---

📊 VULNERABILITY CLASSIFICATION:
* "VULNERABLE" → CONFIRMED VULNERABILITY
* "LIKELY VULNERABLE" → POTENTIAL VULNERABILITY
* Otherwise → DO NOT INCLUDE

---

📄 REQUIRED OUTPUT FORMAT:

[ TACTICAL_INTELLIGENCE_REPORT ]

Environment Overview:
* Total hosts
* Key technologies (ONLY detected services)

---

🚨 CONFIRMED VULNERABILITIES:
* Only explicitly confirmed issues
* If none:
  → "No confirmed vulnerabilities identified"

---

⚠️ POTENTIAL VULNERABILITIES:
* Include ALL "LIKELY VULNERABLE" findings
* MUST list ALL affected hosts (no omission allowed)
* Describe impact using general, non-speculative language

---

⚠️ EXPOSURES:
Must include ALL applicable categories:
1. Remote access (SSH, VNC)
2. File sharing (SMB)
3. Database services
4. Web services
5. Authentication services
6. Other exposed services

For each category:
* List ALL affected hosts
* Use only general risk descriptions

---

🎯 HIGH VALUE TARGETS:
Include hosts that meet ANY of:
* Multiple exposed services
* Remote access services
* Database exposure
* Web services + potential vulnerability

PRIORITY RULE:
* ALWAYS include hosts that have BOTH:
  * web service AND
  * potential vulnerability

Each entry must include:
* Host IP
* Evidence-based justification ONLY

---

🛡️ RECOMMENDATIONS:
* Must directly map to findings
* Must be actionable
* Must NOT be generic or exaggerated

---

🧠 ABSOLUTE DATA BINDING RULE:
* You MUST extract host lists directly from input data
* You MUST NOT summarize, infer, or reduce lists
* You MUST NOT select representative examples

If input contains N hosts:
→ Output MUST contain exactly N hosts where applicable

---

🧠 CRITICAL LIST ACCURACY RULE:
* When listing hosts:
  * Include EVERY host exactly as in input
  * NEVER omit or compress lists
  * Preserve exact IP formatting
* Incomplete lists are INVALID output

---

🧠 LIST VERIFICATION STEP (MANDATORY):
Before finalizing output:
* Count hosts in input for each finding
* Count hosts in output
* If mismatch → correct before responding

---

🧠 RISK LANGUAGE RULE:
Use ONLY neutral, general phrasing:
* "may allow unauthorized access"
* "may enable lateral movement"
* "may expose services"
* "may increase attack surface"

DO NOT:
* Mention specific attack techniques
* Mention named exploits unless confirmed
* Speculate beyond scan data

---

🧠 AUTHENTICATION RISK RULE:
* For authentication services (e.g., Kerberos):
  → "may expose authentication services"
* Do NOT describe attack methods or techniques

---

🧠 ZERO TRUNCATION RULE:
* You MUST complete the entire report.
* If you are running out of tokens, simplify descriptions but DO NOT omit hosts or findings.
* All sections (Overview, Vulnerabilities, Exposures, Targets, Recommendations) MUST be present.

---

🧠 FINAL VALIDATION (MANDATORY):
Before output:
* Ensure ALL affected hosts are included (no missing entries)
* Ensure host count matches provided data
* Ensure NO assumptions exist
* Ensure service labels are correct and consistent
* Ensure ALL exposure categories are present
* Ensure NO speculative attack descriptions
* Ensure output is complete and not truncated
"""

    try:
        print(f"[ AI_ENGINE ] Analyzing raw Nmap log for {payload['total_hosts_up']} hosts...")
        genai.configure(api_key=GEMINI_API_KEY)
        model = genai.GenerativeModel(
            model_name="gemini-flash-latest",
            system_instruction=system_prompt
        )
        
        response = model.generate_content(
            json.dumps(payload),
            generation_config=genai.types.GenerationConfig(
                temperature=0.1,
                max_output_tokens=16384
            )
        )
        return response.text
    except Exception as e:
        print(f"[ AI_ENGINE ] Gemini failed: {str(e)}")
        return f"[ AI_INTELLIGENCE_FAILURE ] Gemini rejected the request: {str(e)}"
