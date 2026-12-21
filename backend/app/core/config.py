
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        extra="ignore",
        case_sensitive=False,
    )

    app_name: str = "APEX VOTE"
    database_url: str
    secret_key: str
    access_token_minutes: int = 60


settings = Settings()
