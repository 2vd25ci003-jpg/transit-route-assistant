"""Public passenger notifications router."""

from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import ServiceNotification
from app.schemas import NotificationOut

router = APIRouter(prefix="/notifications", tags=["notifications"])


@router.get("", response_model=list[NotificationOut])
def list_active_notifications(
    db: Session = Depends(get_db),
) -> list[NotificationOut]:
    """Return active service/bus notifications ordered newest first."""
    rows = (
        db.query(ServiceNotification)
        .filter(ServiceNotification.active == 1)
        .order_by(ServiceNotification.created_at.desc(), ServiceNotification.id.desc())
        .limit(20)
        .all()
    )
    return [NotificationOut.model_validate(r) for r in rows]
