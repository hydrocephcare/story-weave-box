import os, tempfile, unittest
import oli_companion as c

ROWS = [[1700000000001 + i, 500 + i, -1, 3, 5, 1, 2500, 4000, 1] for i in range(3)] + [[1700000000999, 9, -1, 0, 0, 0, 0, 0, 4]]

class T(unittest.TestCase):
    def test_events_skip_manual_and_malformed(self):
        ev = c.to_events("Year 4", ROWS + [[1, 2]])
        self.assertEqual(len(ev), 3)
        self.assertEqual(ev[0], {"deck": "Year 4", "reviewId": 1700000000001, "cardId": 500, "ease": 3, "interval": 5, "timeMs": 4000, "type": 1})
    def test_batch_id_stable(self):
        ev = c.to_events("Year 4", ROWS)
        self.assertEqual(c.batch_id("Year 4", ev), c.batch_id("Year 4", ev))
    def test_sync_advances_cursor_only_on_success(self):
        sent = []
        def post(url, payload, headers):
            sent.append((payload, headers)); return {"accepted": len(payload["events"]), "duplicates": 0}
        st = {"deviceToken": "oli_x", "decks": ["Year 4"]}
        r = c.sync(st, post, lambda a, **k: ["Year 4", "Year 4::S1", "Other"] if a == "deckNames" else (ROWS if k["startID"] == 0 else []))
        self.assertEqual(r["accepted"], 6); self.assertEqual(st["cursors"]["Year 4::S1"], 1700000000003); self.assertNotIn("Other", st["cursors"])
        self.assertEqual(sent[0][1]["Authorization"], "Bearer oli_x")
        self.assertEqual(c.sync(st, post, lambda a, **k: ["Year 4"] if a == "deckNames" else [])["accepted"], 0)
        st2 = {"deviceToken": "t", "decks": ["Year 4"]}
        def boom(*a): raise RuntimeError("down")
        with self.assertRaises(RuntimeError): c.sync(st2, boom, lambda a, **k: ["Year 4"] if a == "deckNames" else ROWS)
        self.assertNotIn("Year 4", st2.get("cursors", {}))
    def test_requires_link_and_deck(self):
        with self.assertRaises(RuntimeError): c.sync({}, None, None)
        r = c.sync({"deviceToken": "t"}, lambda *a: {"accepted": 1, "duplicates": 0}, lambda a, **k: ["Default", "A"] if a == "deckNames" else ROWS)
        self.assertEqual(r["accepted"], 1)  # no deck chosen -> all decks except Default
    def test_state_roundtrip(self):
        p = os.path.join(tempfile.mkdtemp(), "s", "oli.json")
        c.save_state({"a": 1}, p); self.assertEqual(c.load_state(p), {"a": 1}); self.assertEqual(c.load_state(p + "x"), {})

class L(unittest.TestCase):
    def test_link_with_browser_polls_until_approved(self):
        calls, opened = [], []
        def post(url, payload, headers=None):
            calls.append(payload["action"])
            if payload["action"] == "link-start": return {"requestId": "rid", "pollSecret": "sec"}
            return {"status": "pending"} if calls.count("link-poll") < 3 else {"status": "approved", "deviceToken": "tok", "deviceId": "d1"}
        r = c.link_with_browser(post, opened.append, lambda s: None, "https://x.test")
        self.assertEqual(r, {"deviceToken": "tok", "deviceId": "d1"})
        self.assertEqual(opened, ["https://x.test/learning?link=rid"])
        with self.assertRaises(RuntimeError):
            c.link_with_browser(lambda *a, **k: {"requestId": "r", "pollSecret": "s", "status": "pending"}, lambda u: None, lambda s: None, "https://x.test", attempts=2)
    def test_user_agent_is_not_default_python(self):
        import inspect; self.assertIn("AnkiCardMaker/", inspect.getsource(c._post))

unittest.main() if __name__ == "__main__" else None
