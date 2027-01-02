import json,http.server,os
class H(http.server.BaseHTTPRequestHandler):
    def do_POST(s):
        b=s.rfile.read(int(s.headers.get('content-length',0))).decode();print('SRV',s.path[:90],b[:160],flush=True)
        if s.path.startswith('/s'):o={'id_token':'T','refresh_token':'R'}
        elif 'runQuery' in s.path:
            o=[{'readTime':'x'}]
            D=lambda i,t,x,r:{'document':{'name':'x/emerg/'+i,'fields':{'tipo':{'stringValue':t},'nom':{'stringValue':'Ana Prueba'},'txt':{'stringValue':x},'rec':{'stringValue':r},'est':{'stringValue':'nueva'},'cant':{'integerValue':'1'},'can':{'booleanValue':False}}}}
            l=([D('ana_1','apoyo','Cuatro almuerzos','Almuerzo, Agua')] if os.path.exists('/tmp/ap') else [])+([D('ana_2','cortadura','Se corto la mano','Llamar al 9-1-1, Camilla')] if os.path.exists('/tmp/hay') else [])
            o=l or o
        else:o={}
        o=json.dumps(o).encode();s.send_response(200);s.send_header('content-length',str(len(o)));s.end_headers();s.wfile.write(o)
    def log_message(s,*a):pass
http.server.ThreadingHTTPServer(('0.0.0.0',8198),H).serve_forever()
