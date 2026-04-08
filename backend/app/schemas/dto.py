from typing import Literal

from pydantic import BaseModel, Field, model_validator


class LoginRequest(BaseModel):
    username: str
    password: str


class CreateUserRequest(BaseModel):
    username: str = Field(min_length=3, max_length=64)
    display_name: str = Field(min_length=1, max_length=128)
    password: str = Field(min_length=8)
    role_codes: list[str] = ["member"]


class UpdateUserRequest(BaseModel):
    display_name: str | None = None
    status: Literal["active", "disabled"] | None = None
    role_codes: list[str] | None = None


class ResetPasswordRequest(BaseModel):
    new_password: str = Field(min_length=8)


class CreateStorageDirectoryRequest(BaseModel):
    name: str = Field(min_length=1, max_length=128)
    absolute_path: str = Field(min_length=1)


class UpdateStorageDirectoryRequest(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=128)
    absolute_path: str | None = Field(default=None, min_length=1)


class DirectoryCreateRequest(BaseModel):
    parent_id: str | None = None
    name: str = Field(min_length=1, max_length=255)


class DirectoryUpdateRequest(BaseModel):
    name: str = Field(min_length=1, max_length=255)


class DirectoryMoveRequest(BaseModel):
    target_parent_id: str | None = None


class GrantPermissions(BaseModel):
    can_list: bool = False
    can_read: bool = False
    can_upload: bool = False
    can_download: bool = False
    can_manage: bool = False


class DirectoryGrantRequest(BaseModel):
    role_id: str | None = None
    user_id: str | None = None
    permissions: GrantPermissions

    @model_validator(mode="after")
    def validate_target(self):
        if bool(self.role_id) == bool(self.user_id):
            raise ValueError("Exactly one of role_id or user_id is required")
        return self


class UploadSessionCreateRequest(BaseModel):
    directory_id: str
    original_name: str
    mime_type: str
    total_size_bytes: int = Field(gt=0)
    part_size_bytes: int = Field(gt=0)
    total_parts: int = Field(gt=0)
    sha256: str | None = None


class UploadSessionCompleteRequest(BaseModel):
    sha256: str | None = None


class FilePatchRequest(BaseModel):
    original_name: str | None = None
    tag_names: list[str] | None = None


class FileMoveRequest(BaseModel):
    target_directory_id: str
