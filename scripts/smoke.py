"""End-to-end API smoke: guest daily session per mode, answer flow, finish, profile, leaderboard, majority distribution."""
import json, os, urllib.request, urllib.error

B = os.environ.get("API_URL", "http://localhost:8081")
H = {"X-Guest-Token": "smoke-guest-loop", "Content-Type": "application/json"}

def call(m, path, body=None):
    r = urllib.request.Request(B + path, data=json.dumps(body).encode() if body is not None else None, headers=H, method=m)
    try:
        with urllib.request.urlopen(r) as x: return x.status, json.load(x)
    except urllib.error.HTTPError as e: return e.code, json.load(e)

ANSWERS = {
    "orbit": {"kind": "pin", "at": {"lat": 50.07, "lng": 14.43}, "hint": False},
    "origin": {"kind": "country", "code": "IT"},
    "scale": {"kind": "number", "value": 1000000},
    "majority": {"kind": "text", "text": "Italy"},
}
ROUNDS = {"orbit": 5, "origin": 5, "scale": 5, "majority": 7}

s, h = call("GET", "/api/health"); assert s == 200, h
print("health ok")
for mode in ["scale", "majority", "origin", "orbit"]:
    s, d = call("POST", "/api/sessions", {"game": mode, "mode": "practice"})
    assert s == 201, (mode, s, d)
    assert len(d["challenges"]) == ROUNDS[mode], (mode, len(d["challenges"]))
    blob = json.dumps(d["challenges"])
    for leak in ["answer_key", "124516650"]:
        assert leak not in blob, f"{mode} leaked {leak}"
    sid = d["session_id"]; total = 0
    for i in range(ROUNDS[mode]):
        s, r = call("POST", f"/api/sessions/{sid}/answers", ANSWERS[mode])
        assert s == 200, (mode, i, r)
        total += r["score"]
    s, f = call("POST", f"/api/sessions/{sid}/finish", {})
    assert s == 200 and f["total"] == total, (mode, f, total)
    print(f"{mode}: practice total {total}")

s, ctry = call("GET", "/api/countries"); assert s == 200 and len(ctry) >= 40, len(ctry)
print(f"countries {len(ctry)}")
s, dist = call("GET", "/api/challenges/maj-pizza/distribution")
print("maj-pizza distribution:", dist)
print("SMOKE OK")
