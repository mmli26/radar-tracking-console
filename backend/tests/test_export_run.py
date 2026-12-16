import json

from scripts.export_run import export


def test_export_has_every_frame_and_the_fault_changes():
    run = json.loads(json.dumps(export(), allow_nan=False))
    assert [f["scan"] for f in run["frames"]] == list(range(101))
    assert run["snapshot"]["source"] == "recorded"
    assert run["snapshot"]["frames"] == []
    settings = [c["settings"] for c in run["changes"]]
    assert len(settings) == 4
    assert settings[1]["rangeSigmaM"] > settings[0]["rangeSigmaM"]
    assert settings[2]["detectionProbability"] < settings[0]["detectionProbability"]
    assert settings[3] == settings[0]
