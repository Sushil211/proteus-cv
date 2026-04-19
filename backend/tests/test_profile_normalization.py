from sqlalchemy import select

from proteus_cv.db.models import Profile, ProfileFragment, ProfileSource
from proteus_cv.services.profile_normalization import normalize_sources_to_fragments


def test_normalize_sources_merges_split_resume_lines_and_skips_contact_noise(session) -> None:
    profile = Profile(user_id="user", title="Ada Lovelace")
    session.add(profile)
    session.commit()
    session.refresh(profile)

    session.add(
        ProfileSource(
            profile_id=profile.id,
            user_id="user",
            source_type="txt",
            file_name="resume.txt",
            raw_text=(
                "Last Updated on 23rd November 2024\n"
                "ada@example.com | https://github.com/ada\n"
                "Built a payments API in Python and FastAPI,\n"
                "improving developer onboarding and reliability by 20%.\n"
            ),
        )
    )
    session.commit()

    created = normalize_sources_to_fragments(session, profile)
    fragments = session.scalars(
        select(ProfileFragment).where(ProfileFragment.profile_id == profile.id)
    ).all()

    assert created == 1
    assert len(fragments) == 1
    assert "Built a payments API in Python and FastAPI, improving developer onboarding" in fragments[0].content
