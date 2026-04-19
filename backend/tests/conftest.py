import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from proteus_cv.db.base import Base
from proteus_cv.db.models import CreditLedger, DraftDocument, ExportArtifact, JDRequirement, JobPost, Profile, ProfileFragment, ProfileSource, TailoringRun, UsageEvent


@pytest.fixture()
def session() -> Session:
    engine = create_engine("sqlite+pysqlite:///:memory:", future=True)
    Base.metadata.create_all(bind=engine)
    with Session(engine) as session:
        yield session

