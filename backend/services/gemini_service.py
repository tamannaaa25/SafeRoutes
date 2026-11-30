import os
import json
from datetime import datetime, timedelta
from typing import Dict, Any, List, Optional
from dotenv import load_dotenv
from sqlalchemy.orm import Session
from sqlalchemy import func, desc

# -----------------------------------------------------------------------------
# Configuration & API Key Loader
# -----------------------------------------------------------------------------
def get_gemini_api_key() -> str:
    """Reads GEMINI_API_KEY from backend/.env or environment without exposing it to client."""
    current_dir = os.path.dirname(os.path.abspath(__file__))
    backend_dir = os.path.dirname(current_dir)
    root_dir = os.path.dirname(backend_dir)

    for env_file in [
        os.path.join(backend_dir, ".env"),
        os.path.join(root_dir, ".env"),
        ".env",
        "backend/.env"
    ]:
        if os.path.exists(env_file):
            load_dotenv(env_file, override=True)
            key = os.getenv("GEMINI_API_KEY", "").strip()
            if key:
                return key

    return os.getenv("GEMINI_API_KEY", "").strip()


# -----------------------------------------------------------------------------
# Multi-Source PostgreSQL Context Aggregator
# -----------------------------------------------------------------------------
def aggregate_database_context(db: Session, dataset_id: Optional[int] = None, severity_filter: str = "All") -> Dict[str, Any]:
    """
    Extracts empirical metrics across both SafeRoutes 1.0 (accident datasets)
    and SafeRoutes 2.0 (hazards, complaints, repairs, weather alerts).
    """
    try:
        from models import (
            Accident, Dataset, HazardReport, Complaint,
            RoadRepair, WeatherAlert, RoadDamageDetection
        )
    except ImportError:
        from backend.models import (
            Accident, Dataset, HazardReport, Complaint,
            RoadRepair, WeatherAlert, RoadDamageDetection
        )

    # 1. Accident Analytics Query
    acc_query = db.query(Accident).filter(Accident.is_valid == True)
    active_dataset_id = dataset_id
    if dataset_id:
        acc_query = acc_query.filter(Accident.dataset_id == dataset_id)
    else:
        latest = db.query(Dataset).order_by(desc(Dataset.upload_date)).first()
        if latest:
            active_dataset_id = latest.id
            acc_query = acc_query.filter(Accident.dataset_id == latest.id)

    if severity_filter and severity_filter.lower() != "all":
        acc_query = acc_query.filter(func.lower(Accident.severity) == severity_filter.lower())

    total_accidents = acc_query.count()
    total_injuries = acc_query.with_entities(func.coalesce(func.sum(Accident.injuries), 0)).scalar() or 0
    total_fatalities = acc_query.with_entities(func.coalesce(func.sum(Accident.fatalities), 0)).scalar() or 0

    # Top high-crash locations
    loc_results = (
        acc_query.with_entities(
            Accident.location,
            func.count(Accident.id).label("crashes"),
            func.coalesce(func.sum(Accident.injuries), 0).label("injuries"),
            func.coalesce(func.sum(Accident.fatalities), 0).label("fatalities")
        )
        .group_by(Accident.location)
        .order_by(desc("crashes"), desc("fatalities"))
        .limit(6)
        .all()
    )
    top_locations = [
        {"location": loc, "crashes": crashes, "injuries": int(inj), "fatalities": int(fat)}
        for loc, crashes, inj, fat in loc_results
    ]

    # Fatal casualty locations
    fatal_results = (
        acc_query.filter(Accident.fatalities > 0)
        .with_entities(
            Accident.location,
            func.sum(Accident.fatalities).label("fatalities"),
            func.count(Accident.id).label("crashes")
        )
        .group_by(Accident.location)
        .order_by(desc("fatalities"))
        .limit(4)
        .all()
    )
    fatal_locations = [
        {"location": loc, "fatalities": int(fat), "crashes": crashes}
        for loc, fat, crashes in fatal_results
    ]

    # Weather distribution
    weather_results = (
        acc_query.with_entities(Accident.weather_condition, func.count(Accident.id))
        .group_by(Accident.weather_condition)
        .order_by(desc(func.count(Accident.id)))
        .all()
    )
    weather_dist = [{"name": w or "Unknown", "value": cnt} for w, cnt in weather_results]

    fog_count = sum(cnt for w, cnt in weather_results if w and "fog" in w.lower())

    # 2. SafeRoutes 2.0: Active & Verified Road Hazards
    hazards = (
        db.query(HazardReport)
        .filter(HazardReport.status.in_(["Pending", "Verified", "Assigned", "In Progress"]))
        .order_by(desc(HazardReport.created_at))
        .limit(10)
        .all()
    )
    total_active_hazards = db.query(HazardReport).filter(HazardReport.status.in_(["Pending", "Verified", "Assigned", "In Progress"])).count()
    hazard_data = [
        {
            "id": h.id,
            "uid": h.report_uid,
            "category": h.category,
            "title": h.title,
            "severity": h.severity,
            "status": h.status,
            "location": h.location_name,
            "upvotes": h.upvotes or 0
        }
        for h in hazards
    ]

    # 3. SafeRoutes 2.0: Citizen Complaints
    complaints = (
        db.query(Complaint)
        .filter(Complaint.status.in_(["Submitted", "Under Investigation", "Assigned", "In Progress"]))
        .order_by(desc(Complaint.created_at))
        .limit(8)
        .all()
    )
    total_active_complaints = db.query(Complaint).filter(Complaint.status.in_(["Submitted", "Under Investigation", "Assigned", "In Progress"])).count()
    complaint_data = [
        {
            "id": c.id,
            "tracking_id": c.tracking_id,
            "category": c.category,
            "title": c.title,
            "priority": c.priority,
            "status": c.status,
            "location": c.location_name
        }
        for c in complaints
    ]

    # 4. SafeRoutes 2.0: Active Weather Alerts
    weather_alerts = (
        db.query(WeatherAlert)
        .filter(WeatherAlert.is_active == True)
        .order_by(desc(WeatherAlert.issued_at))
        .limit(5)
        .all()
    )
    active_alerts = [
        {
            "title": a.alert_title,
            "severity": a.severity,
            "condition": a.condition_type,
            "corridors": a.affected_corridors_json
        }
        for a in weather_alerts
    ]

    # 5. SafeRoutes 2.0: Road Repairs & Budget
    repairs = (
        db.query(RoadRepair)
        .filter(RoadRepair.status.in_(["Planned", "Approved", "In Progress"]))
        .limit(5)
        .all()
    )
    repair_data = [
        {
            "title": r.project_title,
            "location": r.location_name,
            "department": r.department,
            "status": r.status,
            "cost": r.estimated_cost
        }
        for r in repairs
    ]

    return {
        "dataset_id": active_dataset_id,
        "total_accidents": total_accidents,
        "total_injuries": int(total_injuries),
        "total_fatalities": int(total_fatalities),
        "top_locations": top_locations,
        "fatal_locations": fatal_locations,
        "weather_dist": weather_dist,
        "fog_crashes": fog_count,
        "total_active_hazards": total_active_hazards,
        "hazards": hazard_data,
        "total_active_complaints": total_active_complaints,
        "complaints": complaint_data,
        "weather_alerts": active_alerts,
        "repairs": repair_data,
    }


# -----------------------------------------------------------------------------
# Deterministic Rule-Based Fallback Engine
# -----------------------------------------------------------------------------
def generate_deterministic_rule_recommendations(ctx: Dict[str, Any]) -> List[Dict[str, Any]]:
    """
    Generates structured, evidence-grounded recommendations strictly analyzing
    actual PostgreSQL records without calling external APIs.
    """
    recs = []
    rec_id = 1
    now_iso = datetime.utcnow().isoformat()

    # Rule 1: Fatal Casualty Sites -> CRITICAL Priority
    for f in ctx.get("fatal_locations", [])[:3]:
        loc = f.get("location", "Chandigarh Corridor")
        fatalities = f.get("fatalities", 1)
        crashes = f.get("crashes", 1)
        recs.append({
            "id": rec_id,
            "title": f"Speed Mitigation & Pedestrian Refuge at {loc}",
            "location": loc,
            "priority": "CRITICAL",
            "problem": f"Severe casualty concentration with {fatalities} recorded fatalities across {crashes} collision incidents.",
            "evidence": f"Logged {fatalities} fatalities and {crashes} total crashes in active empirical crash dataset.",
            "intervention": "Conduct immediate safety audit of operating approach speeds, install raised pedestrian crosswalks or median refuge islands, and inspect crash barrier integrity.",
            "reason": "Repeated fatal outcomes indicate high kinetic energy impacts with severe vulnerable road user exposure.",
            "expected_outcome": "Calm traffic approach speeds and eliminate high-velocity pedestrian conflict points.",
            "related_metrics": {"crashes": crashes, "fatalities": fatalities},
            "source": "Rule-Based Fallback",
            "generated_at": now_iso
        })
        rec_id += 1

    # Rule 2: High Crash Frequency Intersections -> HIGH Priority
    for l in ctx.get("top_locations", [])[:3]:
        loc = l.get("location", "Major Junction")
        crashes = l.get("crashes", 0)
        fatalities = l.get("fatalities", 0)
        injuries = l.get("injuries", 0)
        if fatalities == 0 and crashes >= 2:
            recs.append({
                "id": rec_id,
                "title": f"Geometric & Signal Phase Separation at {loc}",
                "location": loc,
                "priority": "HIGH",
                "problem": f"Recurring collision frequency ({crashes} crashes, {injuries} injuries) indicates turning conflict bottlenecks.",
                "evidence": f"Recorded {crashes} collisions resulting in {injuries} casualties at this specific intersection.",
                "intervention": "Review amber clearance intervals, introduce protected right-turn signal phases, and install directional lane channelizers.",
                "reason": "Clustered non-fatal crashes indicate driver confusion and conflicting vehicular turning paths.",
                "expected_outcome": "Eliminate angle collisions and reduce peak-hour junction conflict points.",
                "related_metrics": {"crashes": crashes, "injuries": injuries},
                "source": "Rule-Based Fallback",
                "generated_at": now_iso
            })
            rec_id += 1

    # Rule 3: High-Severity Active Road Hazards (SafeRoutes 2.0)
    for h in ctx.get("hazards", [])[:3]:
        loc = h.get("location", "Sector Corridor")
        cat = h.get("category", "Road Damage")
        sev = str(h.get("severity", "High")).capitalize()
        priority_level = "CRITICAL" if sev.lower() == "critical" else "HIGH"
        recs.append({
            "id": rec_id,
            "title": f"Priority Road Repair & Hazard Rectification at {loc}",
            "location": loc,
            "priority": priority_level,
            "problem": f"Active {sev} severity hazard: '{h.get('title')}' ({cat}) pending municipal rectification.",
            "evidence": f"Citizen hazard report #{h.get('uid')} ({h.get('status')}) with {h.get('upvotes', 0)} community upvotes.",
            "intervention": "Deploy Municipal Corporation (MCC) emergency repair taskforce for immediate pavement restoration and drainage clearance.",
            "reason": "Severe pavement defects and waterlogging force sudden erratic lane swerving into adjacent traffic lanes.",
            "expected_outcome": "Restore continuous pavement friction, eliminate tire blowouts, and prevent vehicle hydroplaning.",
            "related_metrics": {"hazard_id": h.get("id"), "category": cat, "severity": sev},
            "source": "Rule-Based Fallback",
            "generated_at": now_iso
        })
        rec_id += 1

    # Rule 4: Citizen Grievances / Signal Outages (SafeRoutes 2.0)
    for c in ctx.get("complaints", [])[:2]:
        if "signal" in c.get("category", "").lower() or "light" in c.get("category", "").lower() or c.get("priority") == "Critical":
            loc = c.get("location", "Sector Roundabout")
            recs.append({
                "id": rec_id,
                "title": f"Traffic Signal Controller Restoration at {loc}",
                "location": loc,
                "priority": "HIGH",
                "problem": f"Active citizen grievance regarding '{c.get('title')}' ({c.get('category')}).",
                "evidence": f"Citizen complaint #{c.get('tracking_id')} flagged as {c.get('priority')} priority.",
                "intervention": "Dispatch Traffic Police & Municipal electrical team to replace faulty controller modules and inspect backup power supply.",
                "reason": "Dark or blinking junction signals cause right-of-way ambiguity and dangerous deadlock collisions.",
                "expected_outcome": "Re-establish synchronized automated traffic control and avoid junction standstills.",
                "related_metrics": {"complaint_id": c.get("id"), "priority": c.get("priority")},
                "source": "Rule-Based Fallback",
                "generated_at": now_iso
            })
            rec_id += 1

    # Rule 5: Weather & Low-Visibility Hazards
    fog_count = ctx.get("fog_crashes", 0)
    total_acc = ctx.get("total_accidents", 1)
    if (total_acc > 0 and (fog_count / total_acc) >= 0.10) or len(ctx.get("weather_alerts", [])) > 0:
        alert_info = ctx.get("weather_alerts", [{}])[0] if ctx.get("weather_alerts") else {}
        corridors = alert_info.get("corridors") or "Madhya Marg & Dakshin Marg Arterials"
        recs.append({
            "id": rec_id,
            "title": f"Low-Visibility Retro-Reflective Delineation along {corridors}",
            "location": corridors,
            "priority": "MEDIUM",
            "problem": f"Historical low-visibility crash patterns ({fog_count} fog incidents) and active weather alerts.",
            "evidence": f"{fog_count} of {total_acc} crashes occurred during dense fog; weather alert '{alert_info.get('title', 'Low Visibility Advisory')}' active.",
            "intervention": "Inspect retro-reflective pavement markers (cat's eyes), install high-visibility LED blinkers at roundabout aprons, and renew thermal road edge markings.",
            "reason": "Reduced sight distance severely impairs driver reaction times and lane-keeping discipline during fog and heavy rain.",
            "expected_outcome": "Enhance corridor guidance and prevent multi-vehicle rear-end collisions during adverse weather.",
            "related_metrics": {"fog_crashes": fog_count, "condition": alert_info.get("condition", "Fog")},
            "source": "Rule-Based Fallback",
            "generated_at": now_iso
        })
        rec_id += 1

    return recs


# -----------------------------------------------------------------------------
# Main AI Recommendations Generator with Gemini & Fallback
# -----------------------------------------------------------------------------
def generate_safety_insights(
    db: Session,
    dataset_id: Optional[int] = None,
    severity_filter: str = "All",
    force_regenerate: bool = False,
    force_fallback: bool = False
) -> Dict[str, Any]:
    """
    Main entrypoint:
    1. Aggregates live PostgreSQL context.
    2. Checks for empty database.
    3. If cached/persisted recommendations exist and not regenerating, loads them.
    4. Attempts Google Gemini synthesis using supported models (unless force_fallback is True).
    5. Automatically falls back to deterministic rule-based engine if Gemini fails, key is missing, or force_fallback is True.
    6. Persists generated recommendations in PostgreSQL.
    """
    try:
        from models import InvestigationRecommendation
    except ImportError:
        from backend.models import InvestigationRecommendation

    # 1. Aggregate Context
    ctx = aggregate_database_context(db, dataset_id, severity_filter)

    total_accidents = ctx.get("total_accidents", 0)
    total_hazards = ctx.get("total_active_hazards", 0)
    total_complaints = ctx.get("total_active_complaints", 0)

    # 2. Check Empty State
    if total_accidents == 0 and total_hazards == 0 and total_complaints == 0:
        return {
            "success": True,
            "error": None,
            "generated_at": datetime.utcnow().isoformat(),
            "source": "SafeRoutes Analytics Engine",
            "model_name": "None (Empty Database)",
            "executive_summary": "No accident, hazard, or complaint records are currently available in the database under the selected filter criteria.",
            "total_recommendations": 0,
            "critical_count": 0,
            "high_count": 0,
            "recommendations": [],
            "key_observations": [],
            "high_risk_corridors_analysis": "",
            "weather_and_visibility_impact": "",
            "recommended_interventions": [],
            "caveat_note": "Awaiting dataset upload or citizen road hazard submissions to compute safety recommendations.",
            "supporting_metrics": ctx
        }

    # 3. Check for Persisted Recommendations (if not regenerating)
    if not force_regenerate and ctx.get("dataset_id"):
        persisted = (
            db.query(InvestigationRecommendation)
            .filter(InvestigationRecommendation.dataset_id == ctx["dataset_id"])
            .order_by(InvestigationRecommendation.id.asc())
            .all()
        )
        if persisted and len(persisted) >= 3:
            recs = []
            crit_count = 0
            high_count = 0
            for idx, p in enumerate(persisted, 1):
                pri = str(p.priority).upper()
                if pri == "CRITICAL":
                    crit_count += 1
                elif pri == "HIGH":
                    high_count += 1
                
                rel_metrics = {}
                try:
                    if p.related_metrics_json:
                        rel_metrics = json.loads(p.related_metrics_json)
                except Exception:
                    rel_metrics = {}

                recs.append({
                    "id": p.id,
                    "title": p.title or f"Safety Intervention at {p.location}",
                    "location": p.location,
                    "priority": pri,
                    "problem": p.problem or "Identified safety hazard from empirical crash records.",
                    "evidence": p.evidence or "",
                    "intervention": p.intervention or p.recommendation,
                    "reason": p.reason or "Evidence-based civil engineering decision support.",
                    "expected_outcome": p.expected_outcome or "Improve corridor safety and reduce conflict points.",
                    "related_metrics": rel_metrics,
                    "source": p.source or "Previously Saved Recommendations",
                    "generated_at": p.created_at.isoformat() if p.created_at else datetime.utcnow().isoformat()
                })

            return {
                "success": True,
                "error": None,
                "generated_at": persisted[0].created_at.isoformat() if persisted[0].created_at else datetime.utcnow().isoformat(),
                "source": persisted[0].source or "Saved Recommendations",
                "model_name": "Stored in Database",
                "executive_summary": f"Displaying {len(recs)} active road safety engineering recommendations grounded in verified PostgreSQL records.",
                "total_recommendations": len(recs),
                "critical_count": crit_count,
                "high_count": high_count,
                "recommendations": recs,
                "key_observations": [],
                "high_risk_corridors_analysis": "",
                "weather_and_visibility_impact": "",
                "recommended_interventions": [
                    {"location": r["location"], "action": r["intervention"], "priority": r["priority"]}
                    for r in recs
                ],
                "caveat_note": "Previously saved decision-support recommendations. Click 'Regenerate' to refresh.",
                "supporting_metrics": ctx
            }

    # 4. Attempt Google Gemini Synthesis
    api_key = get_gemini_api_key()
    gemini_recs = []
    executive_summary = ""
    used_model = "Rule-Based Fallback"
    is_gemini_success = False

    if api_key and not force_fallback:
        top_loc_str = ", ".join([
            f"{l.get('location')} ({l.get('crashes')} crashes, {l.get('fatalities', 0)} deaths, {l.get('injuries', 0)} injuries)"
            for l in ctx.get("top_locations", [])[:5]
        ]) or "None"
        fatal_loc_str = ", ".join([
            f"{l.get('location')} ({l.get('fatalities')} fatalities)"
            for l in ctx.get("fatal_locations", [])[:3]
        ]) or "None"
        hazards_str = ", ".join([
            f"{h.get('title')} at {h.get('location')} ({h.get('category')}, {h.get('severity')})"
            for h in ctx.get("hazards", [])[:4]
        ]) or "None active"
        complaints_str = ", ".join([
            f"{c.get('title')} at {c.get('location')} ({c.get('priority')})"
            for c in ctx.get("complaints", [])[:3]
        ]) or "None"
        weather_str = ", ".join([
            f"{w.get('name')}: {w.get('value')} crashes"
            for w in ctx.get("weather_dist", [])[:4]
        ]) or "Clear"

        prompt = f"""You are a senior traffic safety engineering consultant advising the Chandigarh Road Safety Committee and Municipal Corporation.
Analyze the following VERIFIED empirical data extracted from the SafeRoutes 2.0 PostgreSQL database:

EMPIRICAL DATABASE CONTEXT:
- Total Analyzed Collisions: {total_accidents} (Recorded Injuries: {ctx.get('total_injuries')}, Fatalities: {ctx.get('total_fatalities')})
- High Crash Frequency Junctions: {top_loc_str}
- Locations with Fatal Casualties: {fatal_loc_str}
- Active Citizen Road Hazards: {hazards_str} (Total Active: {total_hazards})
- Active Citizen Complaints: {complaints_str} (Total Active: {total_complaints})
- Environmental & Weather Distribution: {weather_str} (Dense Fog Crashes: {ctx.get('fog_crashes')})

MANDATORY RULES:
1. Ground every recommendation strictly in the actual data provided above. Never invent crash numbers, fatalities, or unmentioned locations.
2. Structure every recommendation as a proposed on-site civil/traffic safety engineering intervention (e.g. geometric redesign, signal timing review, pedestrian refuge, road surfacing, drainage clearing, lighting upgrade).
3. Frame recommendations as hypotheses and candidate sites for engineering audit, NOT proven causation or certainty.
4. Output 4 to 6 structured recommendations in valid JSON matching this schema:
{{
  "executive_summary": "2-3 sentences summarizing key safety patterns and risk concentrations.",
  "recommendations": [
    {{
      "title": "Clear, professional action title (e.g., 'Improve Junction Safety at Tribune Chowk')",
      "location": "Specific location or corridor name from data",
      "priority": "CRITICAL" or "HIGH" or "MEDIUM" or "LOW",
      "problem": "Clear problem identified from empirical evidence",
      "evidence": "Data citation with exact numbers from database",
      "intervention": "Specific recommended engineering or operational action",
      "reason": "Engineering justification for the intervention",
      "expected_outcome": "Measurable, realistic safety outcome",
      "related_metrics": {{"crashes": 0, "fatalities": 0, "hazards": 0, "complaints": 0}}
    }}
  ]
}}"""

        import google.generativeai as genai
        genai.configure(api_key=api_key)

        candidate_models = ["gemini-3.5-flash-lite", "gemini-3.8-flash", "gemini-flash-latest"]
        for model_name in candidate_models:
            try:
                model = genai.GenerativeModel(model_name)
                response = model.generate_content(
                    prompt,
                    generation_config={"response_mime_type": "application/json"},
                    request_options={"timeout": 15}
                )
                parsed = json.loads(response.text)
                recs = parsed.get("recommendations", [])
                if recs and len(recs) > 0:
                    executive_summary = parsed.get("executive_summary", "")
                    for idx, r in enumerate(recs, 1):
                        gemini_recs.append({
                            "id": idx,
                            "title": r.get("title") or f"Safety Recommendation #{idx}",
                            "location": r.get("location") or "Chandigarh Corridor",
                            "priority": str(r.get("priority", "HIGH")).upper(),
                            "problem": r.get("problem") or "Empirical collision and hazard risk concentration.",
                            "evidence": r.get("evidence") or "Grounding verified from database records.",
                            "intervention": r.get("intervention") or "On-site engineering inspection.",
                            "reason": r.get("reason") or "Evidence-based decision support.",
                            "expected_outcome": r.get("expected_outcome") or "Improve road safety and traffic order.",
                            "related_metrics": r.get("related_metrics", {}),
                            "source": "Gemini AI Generated",
                            "generated_at": datetime.utcnow().isoformat()
                        })
                    used_model = f"Google Gemini API ({model_name})"
                    is_gemini_success = True
                    break
            except Exception as e:
                print(f"[Gemini Error on {model_name}] {e}")
                continue

    # 5. Fallback if Gemini unavailable or not configured
    final_recs = []
    source_label = ""
    if is_gemini_success and gemini_recs:
        final_recs = gemini_recs
        source_label = used_model
    else:
        # Deterministic Rule-Based Fallback Engine
        final_recs = generate_deterministic_rule_recommendations(ctx)
        source_label = "Rule-Based Fallback Engine (Deterministic)"
        executive_summary = (
            f"Deterministic engineering analysis synthesized from {total_accidents} collision records, "
            f"{total_hazards} active road hazards, and {total_complaints} citizen grievances."
        )

    crit_count = sum(1 for r in final_recs if str(r.get("priority")).upper() == "CRITICAL")
    high_count = sum(1 for r in final_recs if str(r.get("priority")).upper() == "HIGH")

    # 6. Persist Generated Recommendations into PostgreSQL
    try:
        # Clear previous recommendations for this dataset if regenerating
        if ctx.get("dataset_id"):
            db.query(InvestigationRecommendation).filter(
                InvestigationRecommendation.dataset_id == ctx["dataset_id"]
            ).delete()

        for r in final_recs:
            db_rec = InvestigationRecommendation(
                dataset_id=ctx.get("dataset_id"),
                title=r.get("title"),
                location=r.get("location", "Chandigarh Corridor"),
                problem=r.get("problem"),
                recommendation=r.get("intervention"),
                intervention=r.get("intervention"),
                expected_outcome=r.get("expected_outcome"),
                reason=r.get("reason"),
                priority=r.get("priority", "HIGH"),
                evidence=r.get("evidence"),
                source=r.get("source", source_label),
                related_metrics_json=json.dumps(r.get("related_metrics", {})),
                status="ACTIVE",
                created_at=datetime.utcnow()
            )
            db.add(db_rec)
        db.commit()
    except Exception as persist_err:
        print(f"[Persistence Warning] Failed to persist recommendations: {persist_err}")
        db.rollback()

    return {
        "success": True,
        "error": None,
        "generated_at": datetime.utcnow().isoformat(),
        "source": source_label,
        "model_name": used_model if is_gemini_success else "Rule-Based Fallback Engine",
        "executive_summary": executive_summary,
        "total_recommendations": len(final_recs),
        "critical_count": crit_count,
        "high_count": high_count,
        "recommendations": final_recs,
        "key_observations": [],
        "high_risk_corridors_analysis": "",
        "weather_and_visibility_impact": "",
        "recommended_interventions": [
            {"location": r["location"], "action": r["intervention"], "priority": r["priority"]}
            for r in final_recs
        ],
        "caveat_note": "Recommendations represent candidate sites for on-site civil engineering safety inspection.",
        "supporting_metrics": ctx
    }
