import json,http.server,os
class H(http.server.BaseHTTPRequestHandler):
    def do_POST(s):
        b=s.rfile.read(int(s.headers.get('content-length',0))).decode();print('SRV',s.path[:90],b[:160],flush=True)
        if s.path.startswith('/s'):o={'id_token':'T','refresh_token':'R'}
        elif 'runQuery' in s.path:
            o=[{'readTime':'x'}]
            if os.path.exists('/tmp/hay'):o=[{'document':{'name':'x/emerg/ana_1','fields':{'tipo':{'stringValue':'picadura'},'nom':{'stringValue':'Ana Prueba'},'txt':{'stringValue':'Avispas'},'est':{'stringValue':'nueva'},'cant':{'integerValue':'1'},'can':{'booleanValue':False}}}}]
        else:o={}
        o=json.dumps(o).encode();s.send_response(200);s.send_header('content-length',str(len(o)));s.end_headers();s.wfile.write(o)
    def log_message(s,*a):pass
http.server.ThreadingHTTPServer(('0.0.0.0',8198),H).serve_forever()
