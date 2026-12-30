"""GST pre-checks on extracted invoice JSON. Usage: python gst_checks.py answer_key.json"""
import json,re,sys
A='0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ'
def gstin_ok(g):
    if not re.fullmatch(r'\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]',g): return False
    t=0
    for i,c in enumerate(g[:14]):
        q,r=divmod(A.index(c)*(1+i%2),36); t+=q+r
    return A[-t%36]==g[14]
def check(f,tol=1.0):
    out=[]; near=lambda a,b:abs(a-b)<=tol
    for k in('supplier_name','supplier_gstin','buyer_gstin','invoice_number','invoice_date','taxable_value','grand_total'):
        if f.get(k) in(None,''): out.append(k+': missing')
    for k in('supplier_gstin','buyer_gstin'):
        if f.get(k) and not gstin_ok(f[k]): out.append(k+': invalid')
    L=f.get('line_items') or []
    for n,l in enumerate(L,1):
        if not near(l['quantity']*l['rate'],l['amount']): out.append(f'line {n}: qty x rate != amount')
    tv=f.get('taxable_value'); c,s,i=(f.get(k) or 0 for k in('cgst','sgst','igst'))
    if tv is not None:
        if not near(sum(l['amount'] for l in L),tv): out.append('taxable_value: != sum of lines')
        if f.get('grand_total') is not None and not near(tv+c+s+i,f['grand_total']): out.append('grand_total: != taxable + tax')
    if not near(sum(l['amount']*l['gst_percent']/100 for l in L),c+s+i): out.append('tax: != sum of line tax')
    a,b=f.get('supplier_gstin'),f.get('buyer_gstin')
    # MVP simplification: buyer state stands in for place of supply
    if a and b:
        if a[:2]==b[:2] and i: out.append('tax type: IGST on intra-state')
        if a[:2]!=b[:2] and (c or s): out.append('tax type: CGST/SGST on inter-state')
    return out
if __name__=='__main__':
    for k,v in json.load(open(sys.argv[1])).items(): print(k,check(v.get('expected_fields',v)),'| key:',v.get('expected_flags'))
