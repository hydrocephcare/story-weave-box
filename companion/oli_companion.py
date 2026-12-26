"""OmpathStudy Learning Intelligence companion (Phase 2). Standard library only.

Reads review history for the decks the student selected from Anki (AnkiConnect, localhost)
and uploads it in idempotent batches to /api/oli using a revocable device token.
Only review metadata is sent (card id, deck, ease, interval, time) - never card text.

  python oli_companion.py pair  CODE      # code from the website (Settings > Learning Intelligence)
  python oli_companion.py decks           # list decks
  python oli_companion.py select "Year 4" # choose decks to sync (repeatable)
  python oli_companion.py sync            # upload new reviews
  python oli_companion.py unlink          # forget this device locally
"""
import json, os, sys, urllib.request, hashlib

SITE = os.environ.get("OLI_SITE", "https://www.ompathstudy.com")
ANKI = os.environ.get("ANKI_CONNECT", "http://127.0.0.1:8765")
STATE = os.environ.get("OLI_STATE", os.path.join(os.path.expanduser("~"), ".ompathstudy", "oli.json"))
BATCH = 400


def _post(url, payload, headers=None, timeout=30):
    req = urllib.request.Request(url, json.dumps(payload).encode(), {"Content-Type": "application/json", "User-Agent": "AnkiCardMaker/1.0 (+https://www.ompathstudy.com)", **(headers or {})})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.loads(r.read().decode())


def anki(action, **params):
    out = _post(ANKI, {"action": action, "version": 6, "params": params})
    if out.get("error"):
        raise RuntimeError("AnkiConnect: %s" % out["error"])
    return out["result"]


def link_with_browser(post=None, openurl=None, sleep=None, site=None, attempts=200, label="Windows PC"):
    """One-click link: start a request, open the browser for the student to press Allow, then collect the token."""
    import time, webbrowser
    post = post or _post; openurl = openurl or webbrowser.open; sleep = sleep or time.sleep; site = site or SITE
    started = post(site + "/api/oli", {"action": "link-start"})
    openurl("%s/learning?link=%s" % (site, started["requestId"]))
    for _ in range(attempts):
        sleep(3)
        r = post(site + "/api/oli", {"action": "link-poll", "requestId": started["requestId"], "pollSecret": started["pollSecret"], "label": label})
        if r.get("status") == "approved":
            return {"deviceToken": r["deviceToken"], "deviceId": r["deviceId"]}
    raise RuntimeError("Linking timed out. Press Connect and allow it in the browser within 10 minutes.")


def load_state(path=None):
    try:
        with open(path or STATE, encoding="utf8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return {}


def save_state(state, path=None):
    path = path or STATE
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf8") as f:
        json.dump(state, f)
    try:
        os.chmod(path, 0o600)
    except OSError:
        pass


def to_events(deck, rows):
    """AnkiConnect cardReviews row: [reviewId, cardId, usn, ease, newIvl, prevIvl, factor, timeMs, type]."""
    out = []
    for r in rows:
        if len(r) < 9 or not 1 <= int(r[3]) <= 4:
            continue  # skip manual reschedules (ease 0) and malformed rows
        out.append({"deck": deck, "reviewId": int(r[0]), "cardId": int(r[1]), "ease": int(r[3]),
                    "interval": int(r[4]), "timeMs": int(r[7]), "type": int(r[8])})
    return out


def batch_id(deck, events):
    h = hashlib.sha256(("%s|%s|%s" % (deck, events[0]["reviewId"], events[-1]["reviewId"])).encode()).hexdigest()
    return "b-" + h[:32]  # same events -> same id, so a retry is a safe replay


def sync(state, post=_post, ankifn=anki, site=SITE):
    if not state.get("deviceToken"):
        raise RuntimeError("Not linked yet. Press Connect to OmpathStudy.")
    decks = state.get("decks") or []  # empty means "all my decks"
    cursors = state.setdefault("cursors", {})
    sent = dup = 0
    # cardReviews is not recursive: expand each selected deck to itself plus its sub-decks.
    names = ankifn("deckNames")
    if decks:
        decks = [n for n in names if any(n == d or n.startswith(d + "::") for d in decks)]
    else:
        decks = [n for n in names if n != "Default"]
    for deck in decks:
        rows = ankifn("cardReviews", deck=deck, startID=int(cursors.get(deck, 0)))
        events = sorted(to_events(deck, rows), key=lambda e: e["reviewId"])
        for i in range(0, len(events), BATCH):
            chunk = events[i:i + BATCH]
            res = post(site + "/api/oli", {"action": "ingest", "batchId": batch_id(deck, chunk), "events": chunk},
                       {"Authorization": "Bearer " + state["deviceToken"]})
            sent += res.get("accepted", 0)
            dup += res.get("duplicates", 0)
            cursors[deck] = chunk[-1]["reviewId"]  # advance only after the server accepted the batch
    import time
    state["lastSync"] = int(time.time())
    return {"accepted": sent, "duplicates": dup}


def main(argv):
    cmd = argv[1] if len(argv) > 1 else "help"
    state = load_state()
    if cmd == "pair" and len(argv) > 2:
        res = _post(SITE + "/api/oli", {"action": "pair-complete", "code": argv[2], "label": os.environ.get("COMPUTERNAME", "Windows companion")})
        state.update(deviceToken=res["deviceToken"], deviceId=res["deviceId"])
        save_state(state)
        print("Linked. Next: select a deck, then sync.")
    elif cmd == "decks":
        print("\n".join(anki("deckNames")))
    elif cmd == "select" and len(argv) > 2:
        state["decks"] = argv[2:]
        save_state(state)
        print("Selected:", ", ".join(state["decks"]))
    elif cmd == "sync":
        print(sync(state))
        save_state(state)
    elif cmd == "unlink":
        save_state({})
        print("Unlinked on this PC. Also revoke the device on the website.")
    else:
        print(__doc__)


if __name__ == "__main__":
    main(sys.argv)
