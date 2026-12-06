import io,json,tempfile,unittest,sqlite3
from urllib.parse import urlencode,urlparse,parse_qs
from server import make_app,sha
from refund import record_refund
from cancel_promo import record_cancellation
from concurrent.futures import ThreadPoolExecutor
class Payments(unittest.TestCase):
 def setUp(self):
    self.tmp=tempfile.TemporaryDirectory()
    self.path=self.tmp.name+"/test.sqlite"
    self.app=make_app(self.path,"test-one","test-two","live-one","live-two",True)
    self.key="a"*43
 def tearDown(self): self.tmp.cleanup()
 def req(self,path,data=None):
    raw=(urlencode(data) if path in ("/result","/result.php") else json.dumps(data)).encode()
    status=[]
    env={"REQUEST_METHOD":"POST","PATH_INFO":path,"CONTENT_LENGTH":str(len(raw)),"wsgi.input":io.BytesIO(raw)}
    body=b"".join(self.app(env,lambda s,h:status.append(int(s.split()[0])))).decode()
    return status[0],body
 def order(self,mode="test"):
    return json.loads(self.req("/order",{"code":self.key,"mode":mode})[1])
 def result(self,i,mode="test",amount="399.000000",secret="test-two"):
    return self.req("/result",{"InvId":str(i),"OutSum":amount,"Shp_mode":mode,"SignatureValue":sha(f"{amount}:{i}:{secret}:Shp_mode={mode}")})
 def test_order_signature_and_restore(self):
    a=self.order();i=a["invoice"];q=parse_qs(urlparse(a["checkout"]).query)
    self.assertEqual(q["IsTest"],["1"])
    self.assertEqual(q["SignatureValue"],[sha(f"arsenal-rybaka:399.00:{i}:test-one:Shp_mode=test")])
    self.assertEqual(self.order()["invoice"],i)
    self.assertEqual(self.result(i),(200,"OK"+str(i)))
    self.assertEqual(self.result(i),(200,"OK"+str(i)))
    self.assertEqual(self.order()["state"],"paid")
    self.assertEqual(json.loads(self.req("/status",{"code":"b"*43,"mode":"test"})[1])["state"],"unknown")
    self.assertEqual(self.order("live")["state"],"pending")
 def test_invalid_and_refund(self):
    i=self.order()["invoice"]
    self.assertEqual(self.result(i,secret="wrong")[0],403)
    self.assertEqual(self.result(i,amount="1.00")[0],400)
    self.assertEqual(self.result(i,mode="live",secret="live-two")[0],404)
    self.assertEqual(self.order()["state"],"pending")
    self.result(i)
    self.assertEqual(record_refund(self.path,i,"test",39900,"test.refund-1"),"recorded")
    self.assertEqual(record_refund(self.path,i,"test",39900,"test.refund-1"),"already_recorded")
    with self.assertRaises(ValueError): record_refund(self.path,i,"test",39900,"test.refund-2")
    self.result(i)
    self.assertEqual(self.order()["state"],"refunded")
 def test_fail_success_and_restore_boundaries(self):
    i=self.order()["invoice"]
    for path in ("/success","/fail"):
        statuses=[]
        body=b"".join(self.app({"REQUEST_METHOD":"GET","PATH_INFO":path},lambda s,h:statuses.append(s)))
        self.assertEqual(statuses,["200 OK"])
        self.assertEqual(self.order()["state"],"pending")
    with self.assertRaises(ValueError): record_refund(self.path,i,"test",39900,"refund-pending")
    self.assertEqual(self.result(i)[0],200)
    for mode,amount in (("live",39900),("test",100),("test",40000)):
        with self.assertRaises(ValueError): record_refund(self.path,i,mode,amount,"refund-invalid")
    status=json.loads(self.req("/status",{"code":self.key,"mode":"test"})[1])
    self.assertEqual(status["state"],"paid")
    self.assertEqual(status["invoice"],i)
    # A new device with the recovery code restores the same entitlement, not a new order.
    other_app=make_app(self.path,"test-one","test-two")
    self.app=other_app
    self.assertEqual(json.loads(self.req("/status",{"code":self.key,"mode":"test"})[1]),status)
    self.assertEqual(record_refund(self.path,i,"test",39900,"provider-ref-2"),"recorded")
    self.assertEqual(self.result(i),(200,"OK"+str(i)))
    self.assertEqual(json.loads(self.req("/status",{"code":self.key,"mode":"test"})[1])["state"],"refunded")
 def test_promotion_cap_and_signatures(self):
    self.app=make_app(self.path,"test-one","test-two","live-one","live-two",True,promo_live=True,promo_test=True,promo_limit=2)
    status=json.loads(self.req("/status",{"code":self.key,"mode":"test"})[1]);self.assertEqual(status["price_cents"],19900);self.assertEqual(status["promo_remaining"],2)
    a=self.order();self.assertEqual(a["price_cents"],19900);self.assertEqual(a["promo_remaining"],1)
    q=parse_qs(urlparse(a["checkout"]).query);self.assertEqual(q["OutSum"],["199.00"])
    self.assertEqual(q["SignatureValue"],[sha(f"arsenal-rybaka:199.00:{a['invoice']}:test-one:Shp_mode=test")])
    self.assertEqual(self.order()["invoice"],a["invoice"])
    self.assertNotEqual(self.result(a["invoice"])[0],200)
    self.assertEqual(self.result(a["invoice"],amount="199.000000"),(200,"OK"+str(a["invoice"])))
    self.key="b"*43;b=self.order();self.assertEqual(b["price_cents"],19900)
    self.key="c"*43;c=self.order();self.assertEqual(c["state"],"promo_waiting");self.assertIsNone(c["price_cents"])
    self.assertEqual(c["promo_remaining"],0)
    self.assertEqual(self.order("live")["price_cents"],19900)
    self.app=make_app(self.path,"test-one","test-two","live-one","live-two",True)
    self.key="b"*43;self.assertEqual(self.order()["price_cents"],19900)
    self.assertEqual(self.result(b["invoice"],amount="199.00"),(200,"OK"+str(b["invoice"])))
 def test_one_hundred_confirmed_sales_then_regular(self):
    self.app=make_app(self.path,"test-one","test-two",promo_test=True)
    codes=[sha(str(i))[:43] for i in range(120)]
    def alloc(code):
        return json.loads(self.req("/order",{"mode":"test","code":code})[1])
    with ThreadPoolExecutor(max_workers=12) as pool:
        rows=list(pool.map(alloc,codes))
    reserved=[r for r in rows if r.get("price_cents")==19900]
    self.assertEqual(len(reserved),100)
    self.assertEqual(len({r['invoice'] for r in reserved}),100)
    self.assertEqual(sum(r["state"]=="promo_waiting" for r in rows),20)
    old=reserved[0]["invoice"]
    self.assertTrue(record_cancellation(self.path,old,"test","final-ref-1"))
    self.assertFalse(record_cancellation(self.path,old,"test","final-ref-1"))
    self.assertEqual(self.result(old,amount="199.00")[0],409)
    wait_code=next(k for k,r in zip(codes,rows) if r["state"]=="promo_waiting")
    new=alloc(wait_code)
    self.assertEqual(new["price_cents"],19900)
    self.assertNotEqual(new["invoice"],old)
    for r in reserved[1:]+[new]:
        self.assertEqual(self.result(r["invoice"],amount="199.00")[0],200)
    with self.assertRaises(ValueError): record_cancellation(self.path,new["invoice"],"test","other-ref")
    self.assertEqual(alloc(sha("new")[:43])["price_cents"],39900)
 def test_php_aliases_match_android_and_gateway(self):
    status,payload=self.req("/order.php",{"code":self.key,"mode":"test"})
    self.assertEqual(status,200)
    row=json.loads(payload)
    inv=row["invoice"]; amount="399.00"
    self.assertEqual(self.req("/result.php",{"InvId":str(inv),"OutSum":amount,"Shp_mode":"test","SignatureValue":sha(f"{amount}:{inv}:test-two:Shp_mode=test")}), (200,"OK"+str(inv)))
    self.assertEqual(json.loads(self.req("/status.php",{"code":self.key,"mode":"test"})[1])["state"],"paid")
 def test_live_disabled(self):
    self.app=make_app(self.path,"test-one","test-two")
    self.assertEqual(self.req("/order",{"code":self.key,"mode":"live"})[0],403)
if __name__=="__main__": unittest.main()
