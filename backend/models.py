from sqlalchemy import Column, Integer, String, Float, ForeignKey, DateTime
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func
from .database import Base

class ScanJob(Base):
    __tablename__ = "scanjobs"

    id = Column(Integer, primary_key=True, index=True)
    target = Column(String, index=True)
    status = Column(String, default="pending")  # pending, running, completed, failed
    scan_type = Column(String, default="quick")
    custom_params = Column(String, nullable=True)
    error_message = Column(String, nullable=True)
    logs = Column(String, default="")
    started_at = Column(DateTime, default=func.now())


    total_hosts_up = Column(Integer, default=0)
    completed_at = Column(DateTime, nullable=True)
    ai_summary = Column(String, nullable=True)

    hosts = relationship("Host", back_populates="scan", cascade="all, delete-orphan")

class Host(Base):
    __tablename__ = "hosts"

    id = Column(Integer, primary_key=True, index=True)
    scan_id = Column(Integer, ForeignKey("scanjobs.id"))
    ip_address = Column(String, index=True)
    hostname = Column(String, nullable=True)
    os_hint = Column(String, nullable=True)
    mac_address = Column(String, nullable=True)
    vendor = Column(String, nullable=True)
    risk_score = Column(Integer, default=0)
    notes = Column(String, nullable=True)
    security_flag = Column(String, nullable=True)
    delta_status = Column(String, nullable=True)
    latitude = Column(Float, nullable=True)
    longitude = Column(Float, nullable=True)
    organization = Column(String, nullable=True)
    country = Column(String, nullable=True)
    city = Column(String, nullable=True)

    scan = relationship("ScanJob", back_populates="hosts")
    ports = relationship("Port", back_populates="host", cascade="all, delete-orphan")
    vulnerabilities = relationship("Vulnerability", back_populates="host", cascade="all, delete-orphan")

class Port(Base):
    __tablename__ = "ports"

    id = Column(Integer, primary_key=True, index=True)
    host_id = Column(Integer, ForeignKey("hosts.id"))
    port_number = Column(Integer)
    protocol = Column(String)
    state = Column(String)
    service = Column(String)
    version = Column(String, nullable=True)
    notes = Column(String, nullable=True)
    security_flag = Column(String, nullable=True)
    delta_status = Column(String, nullable=True)

    host = relationship("Host", back_populates="ports")

class Vulnerability(Base):
    __tablename__ = "vulnerabilities"

    id = Column(Integer, primary_key=True, index=True)
    host_id = Column(Integer, ForeignKey("hosts.id"))
    cve_id = Column(String)
    severity = Column(String) # low, medium, high, critical
    cvss_score = Column(Float, default=0.0)
    description = Column(String, nullable=True)

    host = relationship("Host", back_populates="vulnerabilities")
