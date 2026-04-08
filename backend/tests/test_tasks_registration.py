from app.tasks.celery_app import celery_app


def test_preview_task_is_registered():
    include_modules = celery_app.conf.include or ()
    assert "app.tasks.preview" in include_modules
    assert "preview.convert" in celery_app.tasks
