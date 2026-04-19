from __future__ import annotations

from dataclasses import dataclass
from textwrap import dedent
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

from proteus_cv.config import get_settings
from proteus_cv.db.models import JobPost, Profile, ProfileFragment
from proteus_cv.domain.enums import DocumentType
from proteus_cv.domain.schemas import DraftCitation, ProviderStatusResponse, RequirementMatch
from proteus_cv.prompts.tailoring import TAILORING_SYSTEM_PROMPT


@dataclass
class DraftPayload:
    doc_type: DocumentType
    title: str
    body_markdown: str
    structured_json: dict
    citations: list[DraftCitation]


class TailoringProvider:
    provider_name = "unknown"
    model_name = "unknown"

    def generate_documents(
        self,
        *,
        profile: Profile,
        job_post: JobPost,
        fragments: list[ProfileFragment],
        requirement_matches: list[RequirementMatch],
        doc_types: list[DocumentType],
    ) -> list[DraftPayload]:
        raise NotImplementedError

    def is_configured(self) -> bool:
        return True

    def verify_connection(self) -> ProviderStatusResponse:
        return ProviderStatusResponse(
            provider=self.provider_name,
            model=self.model_name,
            fallback_provider=get_settings().llm_fallback_provider,
            configured=self.is_configured(),
            reachable=self.is_configured(),
            message="Local provider is available.",
        )


class CitationOutput(BaseModel):
    model_config = ConfigDict(extra="forbid")

    fragment_id: str
    rationale: str


class GeneratedDocumentOutput(BaseModel):
    model_config = ConfigDict(extra="forbid")

    doc_type: Literal["resume", "cover_letter"]
    title: str
    summary: str
    skills: list[str] = Field(default_factory=list)
    body_markdown: str
    citations: list[CitationOutput] = Field(default_factory=list)


class TailoringResponseOutput(BaseModel):
    model_config = ConfigDict(extra="forbid")

    documents: list[GeneratedDocumentOutput]


class ProviderPingOutput(BaseModel):
    model_config = ConfigDict(extra="forbid")

    ok: bool
    provider: str


def _format_requirement_matches(requirement_matches: list[RequirementMatch]) -> str:
    if not requirement_matches:
        return "No normalized requirements were extracted."
    return "\n".join(
        f"- requirement={match.requirement} | priority={match.priority.value} | matched_fragment_ids={match.matched_fragment_ids}"
        for match in requirement_matches
    )


def _format_fragments(fragments: list[ProfileFragment]) -> str:
    if not fragments:
        return "No profile fragments are available."
    return "\n".join(
        (
            f"- id={fragment.id} | type={fragment.fragment_type} | "
            f"source_backed={'yes' if fragment.source_id else 'no'} | "
            f"skills={fragment.skills} | content={fragment.content}"
        )
        for fragment in fragments
    )


def _build_user_prompt(
    *,
    profile: Profile,
    job_post: JobPost,
    fragments: list[ProfileFragment],
    requirement_matches: list[RequirementMatch],
    doc_types: list[DocumentType],
) -> str:
    requested_docs = ", ".join(doc_type.value for doc_type in doc_types)
    job_text = (job_post.extracted_text or job_post.jd_text or "").strip()
    return dedent(
        f"""
        Create grounded application documents for the requested doc types: {requested_docs}.

        Candidate profile
        - title: {profile.title}
        - headline: {profile.headline or ""}
        - summary: {profile.summary or ""}
        - target_roles: {profile.target_roles}

        Job post
        - title: {job_post.title or ""}
        - company: {job_post.company_name or job_post.source_name or ""}
        - raw_text:
        {job_text}

        Requirement matches
        {_format_requirement_matches(requirement_matches)}

        Evidence fragments
        {_format_fragments(fragments)}

        Rules
        - Only use facts from the provided evidence fragments.
        - Never invent metrics, dates, employers, titles, or skills.
        - Every document must cite only fragment IDs listed in the evidence fragment section.
        - Prefer source-backed experience and project fragments from uploaded resume data over profile summary text.
        - Do not use the summary fragment as the only evidence if non-summary fragments are available.
        - Resume markdown must use sections named `Summary`, `Relevant Skills`, and `Selected Experience`.
        - Resume `Selected Experience` must include 3 to 6 concrete bullets grounded in non-summary fragments when available.
        - Cover letter markdown must use sections named `Opening`, `Evidence Highlights`, and `Closing`.
        - Cover letter `Evidence Highlights` must mention 2 to 4 concrete achievements from cited fragments.
        - The `documents` array must contain exactly the requested doc types and no extras.
        """
    ).strip()


def _validate_requested_docs(
    output: TailoringResponseOutput, requested_doc_types: list[DocumentType]
) -> None:
    requested = {doc_type.value for doc_type in requested_doc_types}
    returned = {document.doc_type for document in output.documents}
    if returned != requested:
        raise RuntimeError(
            f"Provider returned doc types {sorted(returned)} but requested {sorted(requested)}."
        )


def _to_draft_payloads(
    *,
    provider_name: str,
    output: TailoringResponseOutput,
) -> list[DraftPayload]:
    payloads: list[DraftPayload] = []
    for document in output.documents:
        citations = [
            DraftCitation(fragment_id=citation.fragment_id, rationale=citation.rationale)
            for citation in document.citations
        ]
        payloads.append(
            DraftPayload(
                doc_type=DocumentType(document.doc_type),
                title=document.title,
                body_markdown=document.body_markdown,
                structured_json={
                    "summary": document.summary,
                    "skills": document.skills,
                    "provider": provider_name,
                },
                citations=citations,
            )
        )
    return payloads


class HeuristicTailoringProvider(TailoringProvider):
    provider_name = "heuristic"
    model_name = "rule-based"

    def generate_documents(
        self,
        *,
        profile: Profile,
        job_post: JobPost,
        fragments: list[ProfileFragment],
        requirement_matches: list[RequirementMatch],
        doc_types: list[DocumentType],
    ) -> list[DraftPayload]:
        payloads: list[DraftPayload] = []
        top_skills = sorted(
            {
                requirement.requirement
                for requirement in requirement_matches
                if requirement.matched_fragment_ids
            }
        )[:8]
        citations = [
            DraftCitation(fragment_id=fragment.id, rationale="Selected as supporting evidence")
            for fragment in fragments[:8]
        ]

        for doc_type in doc_types:
            if doc_type == DocumentType.RESUME:
                bullets = "\n".join(f"- {fragment.content}" for fragment in fragments[:6])
                summary = (
                    f"{profile.title} with experience aligned to {job_post.title or 'this role'}."
                    if profile.title
                    else "Evidence-grounded candidate profile."
                )
                body = (
                    f"## Summary\n{summary}\n\n"
                    f"## Relevant Skills\n{', '.join(top_skills) or 'Grounded evidence pending'}\n\n"
                    f"## Selected Experience\n{bullets}"
                )
                payloads.append(
                    DraftPayload(
                        doc_type=doc_type,
                        title=f"{profile.title} Resume",
                        body_markdown=body,
                        structured_json={
                            "summary": summary,
                            "skills": top_skills,
                            "provider": self.provider_name,
                        },
                        citations=citations,
                    )
                )
            if doc_type == DocumentType.COVER_LETTER:
                opening = (
                    f"I am excited to apply for {job_post.title or 'this role'} because my background "
                    "maps directly to the technical priorities in the job description."
                )
                evidence_lines = "\n".join(f"- {fragment.content}" for fragment in fragments[:4])
                body = (
                    "## Opening\n"
                    f"{opening}\n\n"
                    "## Evidence Highlights\n"
                    f"{evidence_lines}\n\n"
                    "## Closing\n"
                    "I would welcome the opportunity to contribute this experience to your team."
                )
                payloads.append(
                    DraftPayload(
                        doc_type=doc_type,
                        title=f"{profile.title} Cover Letter",
                        body_markdown=body,
                        structured_json={
                            "summary": opening,
                            "skills": top_skills,
                            "provider": self.provider_name,
                        },
                        citations=citations,
                    )
                )
        return payloads

    def verify_connection(self) -> ProviderStatusResponse:
        settings = get_settings()
        return ProviderStatusResponse(
            provider=self.provider_name,
            model=self.model_name,
            fallback_provider=settings.llm_fallback_provider,
            configured=True,
            reachable=True,
            message="Heuristic fallback is ready.",
        )


class OpenAITailoringProvider(TailoringProvider):
    provider_name = "openai"
    model_name = get_settings().openai_model

    def is_configured(self) -> bool:
        return bool(get_settings().openai_api_key)

    def generate_documents(
        self,
        *,
        profile: Profile,
        job_post: JobPost,
        fragments: list[ProfileFragment],
        requirement_matches: list[RequirementMatch],
        doc_types: list[DocumentType],
    ) -> list[DraftPayload]:
        settings = get_settings()
        if not settings.openai_api_key:
            raise RuntimeError("OPENAI_API_KEY is not set for PROTEUS_LLM_PROVIDER=openai.")

        try:
            from openai import OpenAI
        except ImportError as exc:  # pragma: no cover - optional dependency path
            raise RuntimeError("The `openai` package is not installed.") from exc

        client = OpenAI(api_key=settings.openai_api_key)
        prompt = _build_user_prompt(
            profile=profile,
            job_post=job_post,
            fragments=fragments,
            requirement_matches=requirement_matches,
            doc_types=doc_types,
        )
        response = client.responses.parse(
            model=settings.openai_model,
            input=[
                {"role": "system", "content": TAILORING_SYSTEM_PROMPT},
                {"role": "user", "content": prompt},
            ],
            text_format=TailoringResponseOutput,
        )
        parsed = response.output_parsed
        if not parsed:
            raise RuntimeError("OpenAI did not return a structured tailoring response.")
        _validate_requested_docs(parsed, doc_types)
        return _to_draft_payloads(provider_name=self.provider_name, output=parsed)

    def verify_connection(self) -> ProviderStatusResponse:
        settings = get_settings()
        self.model_name = settings.openai_model
        if not self.is_configured():
            return ProviderStatusResponse(
                provider=self.provider_name,
                model=self.model_name,
                fallback_provider=settings.llm_fallback_provider,
                configured=False,
                reachable=False,
                message="OPENAI_API_KEY is missing.",
            )
        try:
            from openai import OpenAI
        except ImportError as exc:  # pragma: no cover
            return ProviderStatusResponse(
                provider=self.provider_name,
                model=self.model_name,
                fallback_provider=settings.llm_fallback_provider,
                configured=True,
                reachable=False,
                message=f"`openai` package is not installed: {exc}",
            )
        client = OpenAI(api_key=settings.openai_api_key)
        response = client.responses.parse(
            model=settings.openai_model,
            input=[
                {"role": "system", "content": "Return the requested structured health response."},
                {"role": "user", "content": "Return ok=true and provider='openai'."},
            ],
            text_format=ProviderPingOutput,
        )
        parsed = response.output_parsed
        if not parsed or not parsed.ok:
            raise RuntimeError("OpenAI provider check did not return the expected payload.")
        return ProviderStatusResponse(
            provider=self.provider_name,
            model=settings.openai_model,
            fallback_provider=settings.llm_fallback_provider,
            configured=True,
            reachable=True,
            message="OpenAI structured output check succeeded.",
        )


class GeminiTailoringProvider(TailoringProvider):
    provider_name = "gemini"
    model_name = get_settings().gemini_model

    def is_configured(self) -> bool:
        return bool(get_settings().gemini_api_key)

    def generate_documents(
        self,
        *,
        profile: Profile,
        job_post: JobPost,
        fragments: list[ProfileFragment],
        requirement_matches: list[RequirementMatch],
        doc_types: list[DocumentType],
    ) -> list[DraftPayload]:
        settings = get_settings()
        if not settings.gemini_api_key:
            raise RuntimeError("GEMINI_API_KEY is not set for PROTEUS_LLM_PROVIDER=gemini.")

        try:
            from google import genai
        except ImportError as exc:  # pragma: no cover - optional dependency path
            raise RuntimeError("The `google-genai` package is not installed.") from exc

        client = genai.Client(api_key=settings.gemini_api_key)
        prompt = (
            f"{TAILORING_SYSTEM_PROMPT.strip()}\n\n"
            f"{_build_user_prompt(profile=profile, job_post=job_post, fragments=fragments, requirement_matches=requirement_matches, doc_types=doc_types)}"
        )
        response = client.models.generate_content(
            model=settings.gemini_model,
            contents=prompt,
            config={
                "response_mime_type": "application/json",
                "response_json_schema": TailoringResponseOutput.model_json_schema(),
            },
        )
        if not response.text:
            raise RuntimeError("Gemini did not return a structured tailoring response.")
        parsed = TailoringResponseOutput.model_validate_json(response.text)
        _validate_requested_docs(parsed, doc_types)
        return _to_draft_payloads(provider_name=self.provider_name, output=parsed)

    def verify_connection(self) -> ProviderStatusResponse:
        settings = get_settings()
        self.model_name = settings.gemini_model
        if not self.is_configured():
            return ProviderStatusResponse(
                provider=self.provider_name,
                model=self.model_name,
                fallback_provider=settings.llm_fallback_provider,
                configured=False,
                reachable=False,
                message="GEMINI_API_KEY is missing.",
            )
        try:
            from google import genai
        except ImportError as exc:  # pragma: no cover
            return ProviderStatusResponse(
                provider=self.provider_name,
                model=self.model_name,
                fallback_provider=settings.llm_fallback_provider,
                configured=True,
                reachable=False,
                message=f"`google-genai` package is not installed: {exc}",
            )
        client = genai.Client(api_key=settings.gemini_api_key)
        response = client.models.generate_content(
            model=settings.gemini_model,
            contents="Return ok=true and provider='gemini'.",
            config={
                "response_mime_type": "application/json",
                "response_json_schema": ProviderPingOutput.model_json_schema(),
            },
        )
        if not response.text:
            raise RuntimeError("Gemini provider check returned an empty response.")
        parsed = ProviderPingOutput.model_validate_json(response.text)
        if not parsed.ok:
            raise RuntimeError("Gemini provider check did not return ok=true.")
        return ProviderStatusResponse(
            provider=self.provider_name,
            model=settings.gemini_model,
            fallback_provider=settings.llm_fallback_provider,
            configured=True,
            reachable=True,
            message="Gemini structured output check succeeded.",
        )


def create_tailoring_provider(provider_name: str) -> TailoringProvider:
    provider = provider_name.strip().lower()
    if provider == "heuristic":
        return HeuristicTailoringProvider()
    if provider == "openai":
        return OpenAITailoringProvider()
    if provider == "gemini":
        return GeminiTailoringProvider()
    raise RuntimeError(
        f"Unsupported provider '{provider_name}'. "
        "Use one of: heuristic, openai, gemini."
    )


def get_tailoring_provider() -> TailoringProvider:
    settings = get_settings()
    return create_tailoring_provider(settings.llm_provider)
