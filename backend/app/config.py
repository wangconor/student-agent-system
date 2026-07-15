from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    anthropic_api_key: str
    router_model: str = "claude-haiku-4-5-20251001"
    worker_model: str = "claude-sonnet-4-6"
    database_url: str
    canvas_base_url: str = ""
    canvas_token: str = ""
    google_application_credentials: str = "./service-account.json"
    drive_notes_folder_id: str = ""
    google_calendar_id: str = ""  # a calendar shared (edit) with the service account
    voyage_api_key: str = ""
    embedding_model: str = "voyage-3"
    embedding_dims: int = 1024
    daily_token_cap: int = 2_000_000


settings = Settings()
