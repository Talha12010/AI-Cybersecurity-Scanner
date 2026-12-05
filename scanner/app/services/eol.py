from __future__ import annotations

from dataclasses import dataclass
from datetime import date, datetime

import httpx

from app.core.config import settings

EOL_PRODUCTS = {
    "wordpress": "wordpress",
    "drupal": "drupal",
    "joomla": "joomla",
    "php": "php",
    "nginx": "nginx",
    "apache": "apache-httpd",
    "mysql": "mysql",
    "nodejs": "nodejs",
}

EOL_API = "https://endoflife.date/api/{product}.json"


@dataclass
class EolResult:
    product: str
    cycle: str | None
    eol: bool
    eol_date: str | None
    latest: str | None
    outdated: bool


def _parse_date(value) -> date | None:
    if not value or isinstance(value, bool):
        return None
    try:
        return datetime.strptime(str(value), "%Y-%m-%d").date()
    except ValueError:
        return None


class EndOfLifeClient:
    """Checks end-of-life status against the public endoflife.date dataset."""

    def __init__(self, config=None) -> None:
        self.config = config or settings
        self._cache: dict[str, list[dict]] = {}

    async def check(self, product_key: str, version: str) -> EolResult | None:
        product = EOL_PRODUCTS.get(product_key.lower())
        if not product or not version or not self.config.enable_eol_check:
            return None
        cycles = await self._fetch(product)
        if not cycles:
            return None

        parts = version.split(".")
        candidates = [".".join(parts[:2]), parts[0]] if len(parts) >= 2 else [parts[0]]
        cycle_data = None
        for candidate in candidates:
            cycle_data = next((cycle for cycle in cycles if str(cycle.get("cycle")) == candidate), None)
            if cycle_data:
                break
        if not cycle_data:
            return None

        eol_value = cycle_data.get("eol")
        eol_date = _parse_date(eol_value)
        is_eol = eol_value is True or (eol_date is not None and eol_date <= date.today())
        latest = str(cycle_data.get("latest") or "") or None
        outdated = False
        if latest and latest != version:
            try:
                outdated = tuple(int(p) for p in latest.split(".")) > tuple(int(p) for p in version.split("."))
            except ValueError:
                outdated = False

        return EolResult(
            product=product,
            cycle=str(cycle_data.get("cycle")),
            eol=is_eol,
            eol_date=str(eol_value) if eol_date else None,
            latest=latest,
            outdated=outdated,
        )

    async def _fetch(self, product: str) -> list[dict]:
        if product in self._cache:
            return self._cache[product]
        try:
            async with httpx.AsyncClient(timeout=httpx.Timeout(10.0), trust_env=False) as client:
                response = await client.get(EOL_API.format(product=product))
                if response.status_code != 200:
                    self._cache[product] = []
                    return []
                data = response.json()
                self._cache[product] = data if isinstance(data, list) else []
        except (httpx.HTTPError, ValueError):
            self._cache[product] = []
        return self._cache[product]
