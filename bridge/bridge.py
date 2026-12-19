#!/usr/bin/env python3
"""Muse direct bridge: OpenAI-compatible HTTP server.

POST /v1/chat/completions -> writes a job into queue/, waits for the
Muse hook worker to write responses/{id}.json, returns OpenAI-format JSON.
The "provider" behind this endpoint is the Muse assistant itself.
Stdlib only.
"""
import json
import os
import time
import uuid
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

BASE = os.path.dirname(os.path.abspath(__file__))
QUEUE = os.path.join(BASE, "queue")
RESP = os.path.join(BASE, "responses")
KEYFILE = os.path.join(BASE, "bridge.key")
PORT = int(os.environ.get("BRIDGE_PORT", "8095"))
WAIT_SECS = int(os.environ.get("BRIDGE_WAIT_SECS", "240"))
MODEL_ID = os.environ.get("BRIDGE_MODEL_ID", "muse/assistant")

_key = None


def get_key():
    global _key
    if _key is None:
        with open(KEYFILE) as f:
            _key = f.read().strip()
    return _key


class H(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def _send(self, code, obj):
        body = json.dumps(obj).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _auth(self):
        return self.headers.get("Authorization", "") == "Bearer " + get_key()

    def do_GET(self):
        if self.path.rstrip("/") == "/v1/models":
            if not self._auth():
                return self._send(401, {"error": "unauthorized"})
            return self._send(200, {"object": "list", "data": [
                {"id": MODEL_ID, "object": "model", "created": int(time.time()),
                 "owned_by": "muse"}]})
        return self._send(404, {"error": "not found"})

    def do_POST(self):
        if self.path.rstrip("/") != "/v1/chat/completions":
            return self._send(404, {"error": "not found"})
        if not self._auth():
            return self._send(401, {"error": {"message": "unauthorized", "type": "auth"}})
        try:
            n = int(self.headers.get("Content-Length", 0))
            req = json.loads(self.rfile.read(n) or b"{}")
        except Exception:
            return self._send(400, {"error": "bad json"})
        messages = req.get("messages") or []
        if not messages:
            return self._send(400, {"error": "no messages"})
        stream = bool(req.get("stream"))
        job_id = uuid.uuid4().hex[:16]
        job = {
            "id": job_id,
            "model": req.get("model") or MODEL_ID,
            "messages": messages[-20:],
            "temperature": req.get("temperature"),
            "max_tokens": req.get("max_tokens"),
            "created_at": time.time(),
        }
        os.makedirs(QUEUE, exist_ok=True)
        os.makedirs(RESP, exist_ok=True)
        with open(os.path.join(QUEUE, job_id + ".json"), "w") as f:
            json.dump(job, f)

        rpath = os.path.join(RESP, job_id + ".json")
        deadline = time.time() + WAIT_SECS
        content, err = None, None
        while time.time() < deadline:
            if os.path.exists(rpath):
                try:
                    with open(rpath) as f:
                        r = json.load(f)
                    content, err = r.get("content"), r.get("error")
                except Exception:
                    err = "bad response file"
                break
            time.sleep(0.5)
        try:
            os.remove(os.path.join(QUEUE, job_id + ".json"))
        except OSError:
            pass
        if err:
            return self._send(500, {"error": err})
        if content is None:
            return self._send(504, {"error": "provider timeout: Muse worker did not answer in time"})

        cid = "chatcmpl-" + job_id
        created = int(time.time())
        model = job["model"]
        if stream:
            return self._sse(cid, created, model, content)
        return self._send(200, {
            "id": cid, "object": "chat.completion", "created": created, "model": model,
            "choices": [{"index": 0,
                         "message": {"role": "assistant", "content": content},
                         "finish_reason": "stop"}],
            "usage": {"prompt_tokens": 0, "completion_tokens": 0, "total_tokens": 0},
        })

    def _sse(self, cid, created, model, content):
        self.send_response(200)
        self.send_header("Content-Type", "text/event-stream")
        self.send_header("Cache-Control", "no-cache")
        self.end_headers()

        def chunk(c, finish=None):
            delta = {"content": c} if c else {"role": "assistant"}
            d = {"id": cid, "object": "chat.completion.chunk", "created": created,
                 "model": model,
                 "choices": [{"index": 0, "delta": delta, "finish_reason": finish}]}
            return ("data: " + json.dumps(d) + "\n\n").encode()

        self.wfile.write(chunk(None))
        step = max(1, len(content) // 8)
        for i in range(0, len(content), step):
            self.wfile.write(chunk(content[i:i + step]))
        self.wfile.write(chunk(None, "stop"))
        self.wfile.write(b"data: [DONE]\n\n")


if __name__ == "__main__":
    ThreadingHTTPServer(("127.0.0.1", PORT), H).serve_forever()
