from __future__ import annotations

from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from typing import Any

from app.core.config import Settings
from app.core.http import SafeHttpClient, SafeHttpError, SafeResponse
from app.core.models import Finding, ScanRequest


@dataclass
class ScanContext:
    request: ScanRequest
    url: str
    hostname: str
    client: SafeHttpClient
    config: Settings
    cache: dict[str, Any] = field(default_factory=dict)

    async def root_response(self) -> SafeResponse:
        if "root_response" not in self.cache:
            try:
                self.cache["root_response"] = await self.client.get(self.url)
            except SafeHttpError as exc:
                self.cache["root_response"] = exc
        result = self.cache["root_response"]
        if isinstance(result, SafeHttpError):
            raise result
        return result

    async def html(self) -> str:
        response = await self.root_response()
        return response.text if response.is_html else ""


class BaseModule(ABC):
    id: str
    name: str
    category: str
    description: str = ""

    @abstractmethod
    async def run(self, context: ScanContext) -> list[Finding]:
        raise NotImplementedError

    def finding(self, **kwargs) -> Finding:
        kwargs.setdefault("module", self.id)
        kwargs.setdefault("category", self.category)
        return Finding(**kwargs)
