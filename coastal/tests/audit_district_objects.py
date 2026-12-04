import struct,collections,sys
from improve_district_surfaces import read,path
NAMES='y1vill y2beach y3rtext y4cape y5out k1yard k2town k3rtext p1port p2cong p3west p4east bid1 bid2 wells1 og1 oob1 oob2 harmst wa1dt wa2ind wa3res sk1dt sk2riv lew1 lew2 aub1 aub2 aug1 fk1 fk2 fk3 fk4 gvcross gvlake gvlily gvwest'.split()
def parse(d):
 h=struct.unpack_from('>10i',d,20);off=236+4*(h[3]+h[7])+40000*sum(not(h[5]&(2<<e)) for e in range(3));a=struct.unpack_from('>%di'%((len(d)-off)//4),d,off)
 assert a[:5]==(0,)*5 and a[5]==a[6] and a[-2:]==(0,0)
 states={7:None}; layers=[]
 for i in range(a[6]):
  nxt={}
  for p in states:
   if p+22>len(a):continue
   v=a[p:p+22];typ=v[11]>>24
   if not(0<=v[1]<40000 and 0<=v[7]<6 and v[10]==0 and 0<=typ<=5 and v[8]>>24==typ and v[18]==0):continue
   sizes= {0:(22,23,24),1:(32,),2:(22,23,24),3:(22,),4:(22,),5:(26,) if 0x5000010<=v[11]<=0x5000017 else (22,)}[typ]
   for n in sizes:nxt[p+n]=p
  if not nxt:raise ValueError(f'object {i} unresolved')
  layers.append(nxt);states=nxt
 p=len(a)-2
 if p not in states:raise ValueError('object end unresolved')
 records=[]
 for layer in reversed(layers):
  q=layer[p];records.append(a[q:p]);p=q
 return h,list(reversed(records))
if __name__=='__main__':
 f=read(path.read_bytes());ok=0
 for name in NAMES:
  try:
   h,r=parse(f['maps\\'+name+'.map']);c=collections.Counter(v[11]>>24 for v in r);ex=collections.Counter((v[22],v[24]) for v in r if 0x5000010<=v[11]<=0x5000017);print(name,'objects',len(r),'types',dict(c),'exit destinations',dict(ex));ok+=1
  except (ValueError,AssertionError) as e:print(name,'UNRESOLVED',e)
 print('Parsed',ok,'of',len(NAMES))
