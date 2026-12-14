import numpy as np
from scipy.signal import butter,sosfilt,fftconvolve
from scipy.io.wavfile import write
rng=np.random.default_rng(42)
R=32000
T=96
N=T*R
tau=np.pi*2
field=np.zeros([N,2])
def put(t,x,v,pan):
    n=round(t*R)%N
    g=np.array([np.sqrt((1-pan)*.5),np.sqrt((1+pan)*.5)])
    y=x[:,None]*v*g
    last=min(N-n,len(x))
    field[n:n+last]+=y[:last]
    if last<len(y):field[:len(y)-last]+=y[last:]
def hz(m):return 440*2**((m-69)/12)
def note(m,t,d,v,pan,inst):
    n=int(d*R)
    a=np.arange(n)/R
    f=hz(m)
    y=0*a
    if inst=='harp' or inst=='bell':
        bright=inst=='bell'
        for k,r in enumerate([1,2.003,2.995,4.01,5.25,8.06] if bright else [1,2.0003,3.002,4.004,5.008,6.022,7.035,8.043]):
            unit=[1,.36,.19,.075,.04,.05] if bright else [1,.44,.255,.11,.14,.085,.044,.055]
            y+=unit[k]*np.sin(tau*(f*r*a)+rng.uniform(-.2,.2))*np.exp(-a*(2.45+k*.92)/d)
        y*=1-np.exp(-a*(120 if bright else 340))
        if not bright:y+=sosfilt(butter(2,3400,fs=R,output='sos'),rng.normal(0,.09,n))*np.exp(-a*62)
        y*=np.clip((d-a)/.3,0,1)**2
    elif inst=='flute':
        phase=tau*f*a+.12*np.sin(tau*5.25*a)*np.minimum(a*2,1)+.14*np.exp(-a*15)
        y=np.sin(phase)+.132*np.sin(phase*2+.6)+.04*np.sin(phase*3+.4)+.011*np.sin(phase*4)
        y+=sosfilt(butter(2,[900,3300],fs=R,btype='bandpass',output='sos'),rng.normal(0,.066,n))
        y*=np.minimum(a/.098,1)**.78*np.clip((d-a)/.18,0,1)**1.35*(.8+.15*np.sin(np.pi*a/d)+.035*np.cos(tau*a*5.24))
    else:
        for i,de in enumerate([-5,1.3,4.7]):
            ph=tau*f*(2**(de/1200))*a+rng.uniform(-np.pi,np.pi)+.075*np.sin(a*tau*(4.1+i*.36))
            for k,amp in enumerate([1,.55,.31,.16,.09,.08,.06,.05,.04,.027,.02]):
                y+=np.sin((k+1)*ph+rng.uniform(0,tau))*amp/(1+((k+1)*f/1850)**2)
        y*=np.minimum(a/.39,1)**1.35 * np.minimum((d-a)/.66,1)**1.4*.46
    put(t,y,v,pan)
ch={'e':[40,47,52,55,59,64,66],'c':[36,43,48,52,55,59,64],'g':[43,50,55,59,62,67,71],
    'd':[38,45,50,54,57,62,64],'a':[33,40,45,48,52,57,59],'b':[35,42,47,50,54,59,62],
    's':[35,42,47,52,54,59,62],'h':[35,42,47,51,54,59,63]}
form=['ecgdecab','ecgdecsb','cgdaecdh','aecdgcas','ecgdecah','ecgdacsb']
melody=[
['','','','', '71:3 67:2 66:1','64:4 62:2','69:3 67:2 64:1','66:5'],
['64:2 67:1 71:3','72:2 71:1 67:2 64:1','62:2 67:1 69:1 71:2','69:4 66:2','67:2 66:1 64:3','59:3 64:2 67:1','66:3 64:2 62:1','59:4'],
['67:2 71:1 72:3','71:2 67:1 62:3','66:2 69:1 74:3','72:3 69:2 67:1','71:4 67:2','64:4 62:1 64:1','66:3 62:2 57:1','63:4'],
['','','64:3 67:3','66:2 64:1 62:3','59:4','60:2 64:1 67:3','69:4 67:2','66:2 64:1 59:3'],
['71:3 67:2 66:1','64:3 67:1 71:2','74:3 71:2 67:1','69:5','67:3 64:2 62:1','64:4 67:2','69:2 72:1 71:1 69:2','66:2 63:1 59:3'],
['64:5','','','', '60:3 64:2 69:1','67:2 64:1 60:3','59:3 64:3','62:2 59:2']]
for section,phrase in enumerate(form):
    for j,key in enumerate(phrase):
        i=section*8+j
        beat=2*i
        c=ch[key]
        amp=[.8,1,1.06,.81,1.11,.75][section]
        note(c[0],beat-.19,2.66,.111*amp,-.02,'strings')
        for k,z in enumerate([1,3,4]):
            note(c[z],beat-.14+.042*k,2.57,.052*amp,[-.34,.32,.6][k],'strings')
        arp=[[1,4,3,5,3,4],[2,4,5,3,4,5],[1,3,4,5,4,3],[2,4,3,5,4,3]][(j+section)%4]
        for k,z in enumerate(arp):
            if k in [1,4] and section in [0,5] and j%2==1:continue
            tm=beat+k/3+rng.normal(0,.009)
            note(c[z],tm,1.83,[.135,.069,.08,.091,.058,.066][k]*amp*rng.uniform(.85,1.09),-.35+.055*z,'harp')
            if k==0 or (k==3 and section in [1,2,4]):note(c[0]+(0 if k==0 else 12),tm,1.68,.105*amp,.2,'harp')
        if j in [0,2,5] and (section!=5 or j==0):
            note(c[4]+12,beat+.012,3.8,.046,.53,'bell')
            if j==0:note(c[5]+12,beat+1,3,.019,-.45,'bell')
        if section in [1,2,4]:
            for k,v in [(0,.106),(1,.053),(1.666,.036)]:
                if k>1 and j%2==0: continue
                a=np.arange(int(.72*R))/R
                drum=np.sin(tau*(77*a+.94*(1-np.exp(-a*38))))*np.exp(-a*9)
                drum+=rng.standard_normal(len(a))*.043*np.exp(-a*51)
                put(beat+k,drum*np.minimum(a/.006,1),v,.03)
        tm=beat+.037
        for item in melody[section][j].split():
            m,l=map(int,item.split(':'))
            note(m,tm,l/3+.112,.098*amp*(.92 if m>70 else 1.05),.17,'flute')
            if section==4 and l>=3:note(m-12,tm-.05,l/3+.44,.037,-.42,'strings')
            tm+=l/3
mix=field.copy()
for i in range(2):
    a=np.arange(int(R*2.7))/R
    ir=sosfilt(butter(2,5100,fs=R,output='sos'),rng.normal(0,1,len(a)))
    ir*=np.exp(-a*2.6)*np.clip((a-.035)/.062,0,1)
    ir/=np.linalg.norm(ir)
    wet=fftconvolve(field[:,i]*.7+field[:,1-i]*.3,ir)
    wet[:len(wet)-N]+=wet[N:]
    mix[:,i]+=.29*wet[:N]+.117*np.roll(field[:,1-i],int(.51*R))
mix=sosfilt(butter(2,42,btype='highpass',fs=R,output='sos'),mix,axis=0)
mix=np.tanh(mix*1.52)
mix*=.88/np.max(np.abs(mix))
print('peak',abs(mix).max(),'rms',np.sqrt(np.mean(mix**2)))
write('zwillingssee.wav',R,(mix*32767).astype('int16'))
