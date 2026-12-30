import json
from gst_checks import check
T='Testwala Components (Fictional)';D='Dummy Circuits (Fictional)';N='Namuna Textiles (Fictional)'
TG='27ZZZCT0001A1ZL';DG='29ZZZCK0003C1ZK';NG='24ZZZCG0004D1ZV';B='27ZZZCB0002B1Z0'
a=('Steel bracket 40mm','7326',120,85,18,10200);b=('Hex bolt M8 (box)','7318',15,340,18,5100);c=('Rubber gasket','4016',60,22.5,18,1350)
r=('Relay module 12V','8536',40,215,18,8600);w=('Copper wire 1.5sqmm','8544',25,1180,18,29500)
f=('Cotton fabric (metre)','5208',300,96,5,28800);p=('Packing tape (roll)','3919',50,145,18,7250)
# transcribed from Playground output, 30 Dec 2026
R={'01_clean_intra':(T,TG,B,'TC/26-27/0101','05-11-2026',[a,b,c],16650,1498.5,1498.5,None,19647),
'02_clean_inter':(D,DG,B,'DC-2611-042','12-11-2026',[r,w],38100,None,None,6858,44958),
'03_mixed_rates':(N,NG,B,'NT/1187','18/11/2026',[f,p],36050,None,None,2745,38795),
'04_missing_gstin':(T,None,B,'TC/26-27/0109','20-11-2026',[a,b],15300,1377,1377,None,18054),
'05_wrong_total':(T,TG,B,'TC/26-27/0115','24-11-2026',[a,b,c],16650,1498.5,1498.5,None,20547),
'06_wrong_tax_type':(D,DG,B,'DC-2611-058','26-11-2026',[r,w],38100,3429,3429,None,44958),
'07_bad_gstin_check':(N,'24ZZZCG0004D1Z0',B,'NT/1203','28/11/2026',[f,p],36050,None,None,2745,38795),
'08_scan_skewed':(T,TG,B,'TC/26-27/0121','01-12-2026',[a,b,c],16650,1498.5,1498.5,None,19647),
'10_smudged_number':(N,NG,B,'NT/12','06/12/2026',[f,p],36050,None,None,2745,None)}
K='supplier_name supplier_gstin buyer_gstin invoice_number invoice_date line_items taxable_value cgst sgst igst grand_total'.split()
L='description hsn quantity rate gst_percent amount'.split()
key=json.load(open('answer_key.json'));out={};ok=n=0
for k,v in R.items():
    d=dict(zip(K,v));d['line_items']=[dict(zip(L,x)) for x in d['line_items']];out[k]=d
    e=key[k]['expected_fields'];bad=[]
    def cmp(name,x,y):
        global ok,n
        n+=1
        if x==y: ok+=1
        else: bad.append((name,x,y))
    for q in K:
        if q=='line_items':
            assert len(d[q])==len(e[q])
            for i,(x,y) in enumerate(zip(d[q],e[q]),1):
                for z in L: cmp(f'line{i}.{z}',x[z],y[z])
        elif q=='invoice_date': cmp(q,'-'.join(reversed(d[q].replace('/','-').split('-'))),e[q])
        else: cmp(q,d[q],e[q])
    print(k,'wrong:',bad,'| GST flags:',check(d))
print(ok,'/',n);json.dump(out,open('patram_results.json','w'),indent=1)
