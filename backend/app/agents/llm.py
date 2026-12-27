"""Adapter LLM. Bentuk pesan internal: {role, content} untuk teks, lalu diubah ke format tiap penyedia."""
import base64
import json
from dataclasses import dataclass, field

import httpx

from ..core.config import get_settings


class LLMError(Exception):
    pass


class QuotaError(LLMError):
    """Kuota atau batas per menit dari penyedia sudah habis."""


def slim(schema):
    """Membuang bagian JSON Schema yang tidak diterima semua penyedia. Validasi penuh tetap dilakukan Pydantic."""
    if isinstance(schema, list):
        return [slim(x) for x in schema]
    if not isinstance(schema, dict):
        return schema
    if "anyOf" in schema and len(real := [x for x in schema["anyOf"] if x.get("type") != "null"]) == 1:
        schema = {**{k: v for k, v in schema.items() if k != "anyOf"}, **real[0]}
    out = {}
    for k, v in schema.items():
        if k == "properties":
            out[k] = {n: slim(x) for n, x in v.items()}
        elif k not in ("title", "default", "format", "additionalProperties", "minLength", "maxLength", "maxItems"):
            out[k] = slim(v)
    return out


@dataclass
class Call:
    id: str
    name: str
    args: dict


@dataclass
class Reply:
    text: str = ""
    calls: list[Call] = field(default_factory=list)
    raw: object = None


class AnthropicLLM:
    def __init__(self, http_client=None):
        import anthropic
        s = get_settings()
        self.model, self.error = s.llm_model, anthropic.AnthropicError
        self.client = anthropic.Anthropic(api_key=s.llm_api_key, timeout=s.llm_timeout, max_retries=1, http_client=http_client)

    def chat(self, system: str, messages: list, tools: list[dict]) -> Reply:
        extra = {"tools": [{"name": t["name"], "description": t["description"], "input_schema": t["schema"]} for t in tools]} if tools else {}
        try:
            r = self.client.messages.create(model=self.model, max_tokens=700, system=system, messages=messages, **extra)
        except self.error as e:
            if getattr(e, "status_code", None) == 429:
                raise QuotaError("kuota habis") from e
            raise LLMError(type(e).__name__) from e
        out = Reply(raw={"role": "assistant", "content": [b.model_dump(exclude_none=True) for b in r.content]})
        for b in r.content:
            if b.type == "text":
                out.text += b.text
            elif b.type == "tool_use":
                out.calls.append(Call(b.id, b.name, dict(b.input)))
        return out

    def results(self, pairs: list[tuple[Call, str]]) -> list:
        return [{"role": "user", "content": [{"type": "tool_result", "tool_use_id": c.id, "content": v} for c, v in pairs]}]

    def see(self, system: str, prompt: str, image: bytes) -> str:
        return self.chat(system, [{"role": "user", "content": [
            {"type": "image", "source": {"type": "base64", "media_type": "image/jpeg", "data": base64.b64encode(image).decode()}},
            {"type": "text", "text": prompt}]}], []).text


class OpenAILLM:
    """Untuk API berformat OpenAI Chat Completions, termasuk server lokal seperti Ollama."""

    def __init__(self, transport=None):
        s = get_settings()
        self.model = s.llm_model
        headers = {"Authorization": f"Bearer {s.llm_api_key}"} if s.llm_api_key else {}
        self.client = httpx.Client(base_url=s.llm_base_url.rstrip("/"), headers=headers, timeout=s.llm_timeout, transport=transport)

    def chat(self, system: str, messages: list, tools: list[dict]) -> Reply:
        body = {"model": self.model, "messages": [{"role": "system", "content": system}, *messages], **({"reasoning_effort": "low"} if "googleapis" in str(self.client.base_url) else {})}
        if tools:
            body["tools"] = [{"type": "function", "function": {"name": t["name"], "description": t["description"], "parameters": slim(t["schema"])}} for t in tools]
        for attempt in (1, 2):
            try:
                r = self.client.post("/chat/completions", json=body)
                if r.status_code >= 500 and attempt == 1:
                    continue
                if r.status_code == 429:
                    raise QuotaError("kuota habis")
                r.raise_for_status()
                m = r.json()["choices"][0]["message"]
                calls = [Call(c["id"], c["function"]["name"], json.loads(c["function"]["arguments"] or "{}")) for c in m.get("tool_calls") or []]
                return Reply(m.get("content") or "", calls, m)
            except (httpx.HTTPError, KeyError, ValueError) as e:
                if attempt == 2 or not isinstance(e, httpx.TransportError):
                    raise LLMError(type(e).__name__) from e
        raise LLMError("tidak ada jawaban")

    def results(self, pairs):
        return [{"role": "tool", "tool_call_id": c.id, "content": v} for c, v in pairs]

    def see(self, system, prompt, image):
        url = "data:image/jpeg;base64," + base64.b64encode(image).decode()
        return self.chat(system, [{"role": "user", "content": [{"type": "image_url", "image_url": {"url": url}}, {"type": "text", "text": prompt}]}], []).text


def get_llm():
    s = get_settings()
    if not s.llm_ready:
        return None
    return AnthropicLLM() if s.llm_provider == "anthropic" else OpenAILLM()


def transcribe(audio: bytes, filename: str) -> str:
    s = get_settings()
    if not s.stt_model:
        raise LLMError("Layanan suara server belum dikonfigurasi")
    try:
        r = httpx.post(s.llm_base_url.rstrip("/") + "/audio/transcriptions", headers={"Authorization": f"Bearer {s.llm_api_key}"},
                       files={"file": (filename, audio)}, data={"model": s.stt_model, "language": "id"}, timeout=s.llm_timeout)
        r.raise_for_status()
        return r.json()["text"]
    except (httpx.HTTPError, KeyError, ValueError) as e:
        raise LLMError(type(e).__name__) from e
