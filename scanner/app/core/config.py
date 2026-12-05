from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Runtime configuration for the scanning engine.

    All values are environment-driven so no secrets or deployment-specific
    values are hardcoded. Defaults are safe for local development.
    """

    model_config = SettingsConfigDict(env_prefix="SENTINEL_", env_file=".env", extra="ignore")

    scanner_api_key: str = ""
    allowed_ports: str = "80,443"
    max_redirects: int = 5
    request_timeout: float = 15.0
    max_concurrent_scans: int = 2
    max_requests_per_scan: int = 120
    scan_timeout_seconds: int = 300
    max_html_bytes: int = 2_000_000
    max_probe_body_bytes: int = 4096
    osv_api_url: str = "https://api.osv.dev/v1/query"
    enable_osv: bool = True
    enable_eol_check: bool = True
    host: str = "0.0.0.0"
    port: int = 8100
    log_level: str = "info"
    user_agent: str = "SentinelAI-Scanner/1.0 (authorized security assessment)"
    callback_timeout: float = 20.0

    @property
    def allowed_port_list(self) -> set[int]:
        ports: set[int] = set()
        for raw in self.allowed_ports.split(","):
            raw = raw.strip()
            if raw.isdigit():
                ports.add(int(raw))
        return ports or {80, 443}


settings = Settings()
