import os
import sys
import json
from datetime import datetime, date, timedelta

current_dir = os.path.dirname(os.path.abspath(__file__))
parent_dir = os.path.dirname(current_dir)
if current_dir not in sys.path:
    sys.path.insert(0, current_dir)
if parent_dir not in sys.path:
    sys.path.insert(0, parent_dir)

from database import engine, SessionLocal, Base
from models import (
    User, HazardReport, HazardImage, Complaint, ComplaintUpdate,
    EmergencyRequest, AmbulanceAssignment, RoadDamageDetection,
    RoadRepair, MaintenanceBudget, BudgetTransaction, WeatherAlert, Notification
)
from services.auth_service import hash_password

def migrate_and_seed_v2():
    print(">>> [SafeRoutes 2.0] Creating all new database tables in PostgreSQL...")
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()

    try:
        # 1. Seed or retrieve standard test accounts
        users = {
            "authority": {
                "email": "authority@saferoutes.chd.gov.in",
                "password_hash": hash_password("Authority@123"),
                "full_name": "Inspector Rajesh Sharma",
                "role": "authority",
                "phone": "+91 172 2740001",
                "department": "Chandigarh Traffic Police & Road Engineering",
                "badge_id": "CHD-TP-104"
            },
            "citizen": {
                "email": "citizen@example.com",
                "password_hash": hash_password("Citizen@123"),
                "full_name": "Aarav Mehta",
                "role": "citizen",
                "phone": "+91 98765 43210",
                "department": None,
                "badge_id": None
            },
            "ambulance": {
                "email": "ambulance@chandigarh.health.gov.in",
                "password_hash": hash_password("Ambulance@123"),
                "full_name": "Paramedic Vikram Singh",
                "role": "ambulance",
                "phone": "+91 172 2701080",
                "department": "Chandigarh Health & Emergency Services",
                "badge_id": "AMB-CHD-08"
            }
        }

        user_objects = {}
        for role, udata in users.items():
            existing = db.query(User).filter(User.email == udata["email"]).first()
            if not existing:
                u = User(**udata)
                db.add(u)
                db.flush()
                user_objects[role] = u
                print(f"Created default {role} user: {udata['email']}")
            else:
                user_objects[role] = existing
                print(f"Default {role} user already exists: {udata['email']}")

        auth_user = user_objects["authority"]
        cit_user = user_objects["citizen"]
        amb_user = user_objects["ambulance"]

        # 2. Seed baseline Weather Alerts if empty
        if db.query(WeatherAlert).count() == 0:
            alerts = [
                WeatherAlert(
                    alert_title="Dense Fog Warning – Reduced Morning Visibility",
                    severity="Warning",
                    condition_type="Dense Fog",
                    affected_corridors_json=json.dumps([
                        "Dakshin Marg (NH-05)",
                        "Madhya Marg",
                        "Tribune Chowk",
                        "Hallomajra Light Point"
                    ]),
                    advisory_text="Morning visibility below 50 meters expected. Maintain safe following distances, use low-beam fog lamps, and reduce speed along major arterial corridors.",
                    temperature_c=12.5,
                    humidity_pct=94.0,
                    visibility_meters=45.0,
                    is_active=True,
                    issued_at=datetime.utcnow() - timedelta(hours=2),
                    expires_at=datetime.utcnow() + timedelta(hours=10)
                ),
                WeatherAlert(
                    alert_title="Pre-Monsoon Heavy Rain & Waterlogging Advisory",
                    severity="Adverse",
                    condition_type="Heavy Rain",
                    affected_corridors_json=json.dumps([
                        "Sector 35 Roundabout",
                        "Industrial Area Phase 1 Underpass",
                        "Kisan Bhawan Chowk"
                    ]),
                    advisory_text="Localized water pooling reported on inner ring roads. Two-wheelers advised to exercise extra caution on wet asphalt.",
                    temperature_c=24.0,
                    humidity_pct=88.0,
                    visibility_meters=400.0,
                    is_active=True,
                    issued_at=datetime.utcnow() - timedelta(hours=5),
                    expires_at=datetime.utcnow() + timedelta(hours=6)
                )
            ]
            db.add_all(alerts)
            print("Seeded baseline weather alerts.")

        # 3. Seed baseline Hazard Reports if empty
        if db.query(HazardReport).count() == 0:
            hazards = [
                HazardReport(
                    report_uid="HZD-2024-001",
                    user_id=cit_user.id,
                    category="Pothole",
                    title="Deep Pothole on Dakshin Marg Fast Lane",
                    description="Multiple potholes creating dangerous steering swerves near Hallomajra intersection on the eastbound carriage.",
                    severity="High",
                    status="Verified",
                    location_name="Dakshin Marg, near Hallomajra Chowk",
                    latitude=30.7022,
                    longitude=76.7928,
                    assigned_department="Municipal Corporation Road Maintenance",
                    verified_by_id=auth_user.id,
                    upvotes=14,
                    created_at=datetime.utcnow() - timedelta(days=2)
                ),
                HazardReport(
                    report_uid="HZD-2024-002",
                    user_id=cit_user.id,
                    category="Waterlogging",
                    title="Severe Water Accumulation at Industrial Area Underpass",
                    description="Storm drain blocked with silt; standing water exceeding 6 inches during rain showers.",
                    severity="Critical",
                    status="Assigned",
                    location_name="Industrial Area Phase 1 Underpass",
                    latitude=30.7075,
                    longitude=76.7980,
                    assigned_department="Public Health & Drainage Division",
                    verified_by_id=auth_user.id,
                    upvotes=27,
                    created_at=datetime.utcnow() - timedelta(days=1)
                ),
                HazardReport(
                    report_uid="HZD-2024-003",
                    user_id=cit_user.id,
                    category="Broken Streetlight",
                    title="Entire Streetlight Row Dark at Sector 35 Roundabout",
                    description="Four consecutive street poles not illuminating since last weekend, causing poor pedestrian visibility at night.",
                    severity="Medium",
                    status="In Progress",
                    location_name="Sector 34/35 Piccadilly Chowk",
                    latitude=30.7225,
                    longitude=76.7682,
                    assigned_department="Electricity Wing (Municipal Corporation)",
                    verified_by_id=auth_user.id,
                    upvotes=8,
                    created_at=datetime.utcnow() - timedelta(days=4)
                ),
                HazardReport(
                    report_uid="HZD-2024-004",
                    user_id=cit_user.id,
                    category="Non-functional Signal",
                    title="Traffic Light Blinking Red Continuously at Tribune Chowk",
                    description="Automated signal timing malfunctioning during peak morning commute.",
                    severity="High",
                    status="Resolved",
                    location_name="Tribune Chowk (Intersection of Purv & Dakshin Marg)",
                    latitude=30.7061,
                    longitude=76.7905,
                    assigned_department="Chandigarh Traffic Police Engineering",
                    verified_by_id=auth_user.id,
                    resolution_notes="Signal controller chip replaced and synchronized with central control room.",
                    upvotes=19,
                    created_at=datetime.utcnow() - timedelta(days=6)
                )
            ]
            db.add_all(hazards)
            print("Seeded baseline hazard reports.")

        # 4. Seed baseline Complaints if empty
        if db.query(Complaint).count() == 0:
            complaints = [
                Complaint(
                    tracking_id="CMP-2024-0101",
                    user_id=cit_user.id,
                    title="Asphalt Subsidence around Sewer Manhole on Madhya Marg",
                    category="Road Repair",
                    description="Sunken road surface around circular manhole frame creating severe tire impact for two-wheelers in evening traffic.",
                    location_name="Madhya Marg, Sector 17 toward Press Chowk",
                    latitude=30.7415,
                    longitude=76.7780,
                    priority="High",
                    status="In Progress",
                    assigned_department="Engineering Department (Roads Division)",
                    authority_remarks="Work order issued to contractor; leveling and cold-mix patch work scheduled for tonight.",
                    created_at=datetime.utcnow() - timedelta(days=3)
                ),
                Complaint(
                    tracking_id="CMP-2024-0102",
                    user_id=cit_user.id,
                    category="Signal Fault",
                    title="Pedestrian Pelican Crossing Non-Operational near PGIMER Gate 1",
                    description="Elderly patients and hospital visitors unable to safely cross the 6-lane road without active pelican button.",
                    location_name="Vikas Marg, PGIMER Gate 1",
                    latitude=30.7650,
                    longitude=76.7750,
                    priority="Critical",
                    status="Assigned",
                    assigned_department="Traffic Engineering Department",
                    authority_remarks="Inspection completed. Push-button sensor replacement scheduled.",
                    created_at=datetime.utcnow() - timedelta(days=1)
                ),
                Complaint(
                    tracking_id="CMP-2024-0098",
                    user_id=cit_user.id,
                    title="Damaged Median Kerb Stones at ISBT 43 Entrance",
                    category="Road Repair",
                    description="Broken concrete kerb blocks dislodged into vehicle lane causing sudden lane merging.",
                    location_name="Sector 43 ISBT Main Entry Road",
                    latitude=30.7200,
                    longitude=76.7450,
                    priority="Medium",
                    status="Resolved",
                    assigned_department="Municipal Corporation",
                    authority_remarks="Kerb stones aligned and re-cemented with reflective hazard paint applied.",
                    created_at=datetime.utcnow() - timedelta(days=7)
                )
            ]
            db.add_all(complaints)
            print("Seeded baseline complaints.")

        # 5. Seed baseline Emergency Request if empty
        if db.query(EmergencyRequest).count() == 0:
            sos = EmergencyRequest(
                emergency_uid="SOS-2024-0801",
                user_id=cit_user.id,
                contact_name="Aarav Mehta",
                contact_phone="+91 98765 43210",
                latitude=30.7061,
                longitude=76.7905,
                location_name="Tribune Chowk, Chandigarh",
                emergency_type="Road Crash",
                description="Collision between two vehicles; driver in passenger car complaining of chest pain and requires immediate medical attention.",
                severity="Critical",
                status="Ambulance Assigned",
                created_at=datetime.utcnow() - timedelta(minutes=18)
            )
            db.add(sos)
            db.flush()

            assign = AmbulanceAssignment(
                emergency_id=sos.id,
                ambulance_user_id=amb_user.id,
                vehicle_number="CH-01-AMB-108",
                hospital_destination="GMCH Sector 32 Chandigarh",
                assigned_at=datetime.utcnow() - timedelta(minutes=15),
                en_route_at=datetime.utcnow() - timedelta(minutes=12),
                notes="Ambulance en route via Purv Marg; estimated time of arrival 4 minutes."
            )
            db.add(assign)
            print("Seeded baseline active emergency request.")

        # 6. Seed baseline Budgets & Repairs if empty
        if db.query(MaintenanceBudget).count() == 0:
            b1 = MaintenanceBudget(
                fiscal_year="2024-2025",
                department="Chandigarh Municipal Corporation (Road Wing)",
                total_allocated=45000000.0,  # 4.5 Crore INR
                total_spent=28450000.0,
            )
            b2 = MaintenanceBudget(
                fiscal_year="2024-2025",
                department="Traffic Police & Signal Engineering Division",
                total_allocated=18000000.0,  # 1.8 Crore INR
                total_spent=11200000.0,
            )
            b3 = MaintenanceBudget(
                fiscal_year="2024-2025",
                department="Public Health & Storm Drainage Division",
                total_allocated=15000000.0,  # 1.5 Crore INR
                total_spent=9800000.0,
            )
            db.add_all([b1, b2, b3])
            db.flush()

            r1 = RoadRepair(
                project_title="Hot-Mix Asphalt Resurfacing & Rutting Repair on Dakshin Marg",
                department="Chandigarh Municipal Corporation (Road Wing)",
                location_name="Dakshin Marg (Hallomajra to Tribune Chowk)",
                estimated_cost=2450000.0,
                actual_cost=2380000.0,
                priority_level="Critical",
                status="Completed",
                contractor_name="Shivalik Infra Corp Pvt Ltd",
                start_date=date.today() - timedelta(days=25),
                completion_date=date.today() - timedelta(days=5)
            )
            r2 = RoadRepair(
                project_title="Micro-Surfacing and Anti-Skid Texture Overlay at Press Chowk",
                department="Chandigarh Municipal Corporation (Road Wing)",
                location_name="Press Chowk Intersection",
                estimated_cost=1200000.0,
                actual_cost=0.0,
                priority_level="High",
                status="In Progress",
                contractor_name="Apex Road Tech Ltd",
                start_date=date.today() - timedelta(days=3)
            )
            r3 = RoadRepair(
                project_title="Retroreflective Signboard & High-Intensity Delimiter Installation",
                department="Traffic Police & Signal Engineering Division",
                location_name="Madhya Marg Corridor",
                estimated_cost=850000.0,
                actual_cost=0.0,
                priority_level="Medium",
                status="Approved",
                contractor_name="SignSafe Systems",
                start_date=date.today() + timedelta(days=5)
            )
            db.add_all([r1, r2, r3])
            print("Seeded baseline road maintenance budgets and projects.")

        db.commit()
        print(">>> [SafeRoutes 2.0] Database migration & baseline seeding completed successfully!")
    except Exception as e:
        db.rollback()
        print(f"Error during migration: {e}")
        raise e
    finally:
        db.close()

if __name__ == "__main__":
    migrate_and_seed_v2()
