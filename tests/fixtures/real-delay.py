"""Loopback VLESS and HTTPS fixtures for tests/real-delay-isolated.sh."""

import http.server
import json
import os
from pathlib import Path
import socket
import ssl
import subprocess as sp
import sys
import tempfile
import threading
import time
import uuid

if socket.if_nameindex() != [(1, "lo")] or os.getuid() != 0 or len(sys.argv) != 2:
    sys.exit("Run tests/real-delay-isolated.sh in a disposable namespace")

HOST = "delay.test"
LOCAL = "127.0.0.1"


class Handler(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        assert self.path == "/generate_204"
        time.sleep(0.06)
        self.send_response(204)
        self.end_headers()

    def log_message(self, *args):
        pass


def free_port():
    with socket.socket() as sock:
        sock.bind((LOCAL, 0))
        return sock.getsockname()[1]


def probe(mode, user, expected):
    port = free_port()
    inbound = dict(listen=LOCAL, port=port, protocol="dokodemo-door",
                   settings=dict(address=HOST, port=443, network="tcp"))
    endpoint = dict(address=LOCAL, port=proxy,
                    users=[dict(id=user, encryption="none")])
    outbound = dict(tag="proxy", protocol="vless", settings=dict(vnext=[endpoint]),
                    streamSettings=dict(network="tcp", security="none"))
    config = work / "config.json"
    config.write_text(json.dumps(dict(inbounds=[inbound], outbounds=[outbound])))
    result = sp.run(
        ["sh", sys.argv[1], config, HOST, str(port), mode],
        env=dict(os.environ, CURL_CA_BUNDLE=str(cert)),
        capture_output=True, timeout=10, text=True,
    )
    reply = result.stdout.strip()
    print(mode, reply)
    assert proc.poll() is None and not config.exists()
    assert result.returncode == (1 if expected == "isolation" else 0)
    if expected == "204":
        assert reply.startswith("204 ") and float(reply.split()[1]) >= 0.06
    else:
        assert reply == expected


with tempfile.TemporaryDirectory() as directory:
    work = Path(directory)
    key, cert = work / "key", work / "cert"
    sp.run([
        "openssl", "req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "1",
        "-keyout", key, "-out", cert, "-subj", "/CN=" + HOST,
        "-addext", "subjectAltName=DNS:" + HOST,
    ], check=True, stderr=sp.DEVNULL)
    web = http.server.HTTPServer((LOCAL, 0), Handler)
    ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    ctx.load_cert_chain(cert, key)
    web.socket = ctx.wrap_socket(web.socket, server_side=True)
    threading.Thread(target=web.serve_forever, daemon=True).start()

    uid = str(uuid.uuid4())
    proxy = free_port()
    server = dict(
        inbounds=[dict(listen=LOCAL, port=proxy, protocol="vless",
                       settings=dict(clients=[dict(id=uid)], decryption="none"))],
        outbounds=[dict(protocol="freedom",
                        settings=dict(redirect=f"{LOCAL}:{web.server_port}"))],
    )
    path = work / "server.json"
    path.write_text(json.dumps(server))
    proc = sp.Popen(["xray", "run", "-c", path], stdout=sp.DEVNULL, stderr=sp.DEVNULL)
    try:
        # Only sockets owned by the probe group may reach the running Xray.
        rules = f"""
table inet vasle {{
    chain router_output {{
        type filter hook output priority mangle; policy accept;
        meta skgid 1234 return
        tcp dport {proxy} reject
    }}
}}
"""
        sp.run(["nft", "-f", "-"], input=rules, text=True, check=True)
        probe("normal", uid, "failed")
        probe("routed", uid, "204")
        probe("routed", str(uuid.uuid4()), "failed")
        probe("routed", uid, "204")
        sp.run(["nft", "flush", "chain", "inet", "vasle", "router_output"], check=True)
        probe("routed", uid, "isolation")
    finally:
        proc.terminate()
        proc.wait()
        web.shutdown()
