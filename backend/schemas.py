from pydantic import BaseModel
from typing import List, Optional
from datetime import datetime

class PortBase(BaseModel):
    port_number: int
    protocol: str
    state: str
    service: str
    version: Optional[str] = None
    notes: Optional[str] = None
    security_flag: Optional[str] = None

class CVEIntel(BaseModel):
    cve: str
    severity: str
    score: float
    description: str
    public_exploit: bool = False
    exploit_probability: float = 0.0
    exploit_urls: List[str] = []

class PortResponse(PortBase):
    id: int
    cve_intel: List[CVEIntel] = []
    class Config:
        from_attributes = True

class VulnerabilityBase(BaseModel):
    cve_id: str
    severity: str
    cvss_score: float
    description: Optional[str] = None

class VulnerabilityResponse(VulnerabilityBase):
    id: int
    class Config:
        from_attributes = True

class HostBase(BaseModel):
    ip_address: str
    hostname: Optional[str] = None
    os_hint: Optional[str] = None
    mac_address: Optional[str] = None
    vendor: Optional[str] = None
    risk_score: int = 0
    notes: Optional[str] = None
    security_flag: Optional[str] = None
    delta_status: Optional[str] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    organization: Optional[str] = None
    country: Optional[str] = None
    city: Optional[str] = None

class HostResponse(HostBase):
    id: int
    ports: List[PortResponse] = []
    vulnerabilities: List[VulnerabilityResponse] = []
    cve_intel: List[CVEIntel] = []
    class Config:
        from_attributes = True

class ScanJobCreate(BaseModel):
    target: str
    scan_type: str = "quick"
    custom_params: Optional[str] = None

class ScanJobResponse(BaseModel):
    id: int
    target: str
    status: str
    scan_type: str
    custom_params: Optional[str] = None
    error_message: Optional[str] = None
    logs: Optional[str] = ""
    started_at: datetime
    completed_at: Optional[datetime] = None
    total_hosts_up: int = 0
    ai_summary: Optional[str] = None
    hosts: List[HostResponse] = []
    class Config:
        from_attributes = True

class NodeFlagUpdate(BaseModel):
    notes: Optional[str] = None
    security_flag: Optional[str] = None


