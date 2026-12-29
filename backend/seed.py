from sqlalchemy.orm import Session


def seed_if_empty(db: Session) -> None:
    """No dummy data — fresh deployments start completely clean."""
    return None
