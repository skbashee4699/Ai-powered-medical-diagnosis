from sqlalchemy.orm import Session

from app.models import AuditLog, User


def log_event(
    db: Session,
    actor: User | None,
    action: str,
    target_type: str,
    target_id: str | None = None,
    details: str | None = None,
    actor_email: str | None = None,
    actor_role: str | None = None,
) -> None:
    entry = AuditLog(
        actor_id=actor.id if actor else None,
        actor_email=actor.email if actor else (actor_email or "system"),
        actor_role=actor.role if actor else (actor_role or "system"),
        action=action,
        target_type=target_type,
        target_id=str(target_id) if target_id is not None else None,
        details=details,
    )
    db.add(entry)
    db.commit()
