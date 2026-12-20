import argparse
from pathlib import Path
import textwrap
from reportlab.pdfgen import canvas
from reportlab.lib.colors import HexColor
from reportlab.lib.utils import ImageReader
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfbase import pdfmetrics

ROOT=Path(__file__).resolve().parent
A=ROOT.parent
parser=argparse.ArgumentParser(description='Build the Tori Brand Guide PDF')
parser.add_argument('--output',type=Path,default=ROOT/'Tori-Brand-Guide.pdf')
args=parser.parse_args()
for name,file in [('I','Inter-400Regular.ttf'),('B','Inter-700Bold.ttf'),('S','Sora-700Bold.ttf')]:
    pdfmetrics.registerFont(TTFont(name,str(A/'04-Typography'/file)))

W,H=680,900
C='#151519'; R='#242429'; K='#F4F3EC'; O='#FCFBF5'; L='#C6F94A'; G='#518000'; T='#426800'
D='#686870'; M='#A5A5AD'; LINE='#D9D6CA'; LD='#3E3E45'; RED='#A82735'
P=58; IN=W-2*P
c=canvas.Canvas(str(args.output),pagesize=(W,H))
c.setTitle('Tori | Brand Guide v1.1'); c.setAuthor('Tori'); c.setSubject('Brand identity, product design and launch standards')

def color(v): return HexColor(v)
def box(x,y,w,h,fill,stroke=None,r=0):
    if fill:c.setFillColor(color(fill))
    if stroke:c.setStrokeColor(color(stroke))
    c.setLineWidth(.8)
    fun=c.roundRect if r else c.rect
    args=(x,H-y-h,w,h,r) if r else (x,H-y-h,w,h)
    fun(*args,fill=int(bool(fill)),stroke=int(bool(stroke)))
def line(x,y,x2,y2,col=LINE,width=1):
    c.setStrokeColor(color(col)); c.setLineWidth(width); c.line(x,H-y,x2,H-y2)
def dot(x,y,r,col):
    c.setFillColor(color(col));c.circle(x,H-y,r,stroke=0,fill=1)
def txt(s,x,y,size=15,font='I',col=C):
    c.setFont(font,size);c.setFillColor(color(col));c.drawString(x,H-y-size*.85,s)
def wrap(s,w,size,font):
    lines=[]
    for p in s.split('\n'):
        cur=''
        for word in p.split():
            cand=(cur+' '+word).strip()
            if cur and pdfmetrics.stringWidth(cand,font,size)>w:
                lines.append(cur);cur=word
            else:cur=cand
        lines.append(cur)
    return lines
def para(s,x,y,w=IN,size=15,lead=22,col=C,font='I'):
    ls=wrap(s,w,size,font)
    for i,l in enumerate(ls):txt(l,x,y+i*lead,size,font,col)
    return y+lead*len(ls)
def label(s,x,y,col=G):
    txt(s.upper(),x,y,10,'B',col)
def img(file,x,y,w,h):
    path=A/file; image=ImageReader(str(path)); iw,ih=image.getSize(); k=min(w/iw,h/ih); nw,nh=iw*k,ih*k
    c.drawImage(image,x+(w-nw)/2,H-y-(h+nh)/2,nw,nh,mask='auto')
def logo(kind,x,y,w,h):
    img('01-Logos/Tori-'+kind+'.png',x,y,w,h)
def mixline(s,x,y,w=IN):
    return para(s,x,y,w,13,19,D)
def page(n,section,dark=False):
    bg,fg,soft,rule=(C,O,M,LD) if dark else (O,C,D,LINE)
    box(0,0,W,H,bg)
    label('TORI  /  BRAND GUIDE',P,43,L if dark else G)
    rt=pdfmetrics.stringWidth(section.upper(),'B',10)
    label(section,W-P-rt,43,soft)
    line(P,62,W-P,62,rule)
    line(P,846,W-P,846,rule)
    label('SYSTEM v1.1  /  DECEMBER 2026',P,862,soft)
    txt(f'{n:02d}',W-P-19,859,15,'B',fg)
def title(a,b=None,dark=False):
    width = pdfmetrics.stringWidth(a, 'S', 43)
    txt(a,P,94,min(43, 43*IN/width),'S',O if dark else C)
    if b: para(b,P,157,IN,16,23,M if dark else D)
def block(head,body,x,y,w=IN,dark=False):
    label(head,x,y,L if dark else G)
    para(body,x,y+24,w,15,22,O if dark else C)
def row(y,left,right):
    line(P,y-9,W-P,y-9)
    txt(left,P,y,13,'B');para(right,P+173,y,IN-173,13,19,C)

# 01 / cover
page(1,'Identity',True)
for rr in (86,115,144):
    c.setStrokeColor(color(LD));c.setLineWidth(.7);c.circle(473,H-312,rr,stroke=1,fill=0)
logo('Wordmark-On-Dark',P-19,220,405,116)
label('SURINAME',P,161,L)
txt('Jouw mensen.',P,392,53,'S',O)
txt('Jouw feed.',P,455,53,'S',O)
para('A practical identity for the app, its community and everything that introduces Tori to Suriname.',P,548,445,20,28,O)
line(P,666,W-P,666,LD)
block('Use this guide to ship', 'One wordmark. One accent per screen. One clear voice.',P,687,444,True)
c.linkURL('https://jointori.app/',(P,H-814,P+130,H-783),relative=0)
label('JOINTORI.APP',P,793,L)
c.showPage()

# 02 / positioning and voice
page(2,'Positioning and voice')
title('Local by design.','Tori is a social platform for Suriname. It starts with the people you choose to follow.')
box(P,218,IN,130,C,r=18)
label('The promise',P+22,242,L)
txt('Jouw mensen. Jouw feed.',P+22,267,29,'B',O)
para('Volg wie jij kiest.',P+23,312,IN-44,15,21,O)
block('What we build for', 'Someone opening Tori to catch up with friends, family or a local community. Show the newest posts from the people they follow. Keep discovery separate.',P,376,255)
block('How we sound','Use warm, plain Dutch. Say what someone can do next. Use je and jij naturally. Write “Tori” in text; reserve “TORI” for the artwork.',P+299,376,265)
row(534,'Onboarding','Volg wie jij kiest. Je ziet hun nieuwste berichten eerst.')
row(585,'Search','Zoek mensen op Tori.')
row(636,'Email sign-in','Vul je inlogcode in. Controleer ook je spam.')
row(687,'Invite','Nodig vrienden uit.')
row(738,'Privacy','Je berichten zijn openbaar. Je inlogadres staat niet op je profiel.')
mixline('Use Sranan Tongo in campaigns when a fluent local reviewer has checked the line in context. Keep labels and recovery steps in clear Dutch.',P,788)
c.showPage()

# 03 / logo
page(3,'Identity assets')
title('Let the mark breathe.','Use the approved outlines. The lime dot is part of the mark, not a movable graphic.')
for x,fill,word,soft in [(P,C,'Wordmark-On-Dark',M),(P+286,K,'Wordmark-On-Light',D)]:
    box(x,219,278,162,fill,r=15)
    logo(word,x+20,244,238,82)
    label('DARK SURFACE' if fill==C else 'LIGHT SURFACE',x+17,351,soft)
box(P,411,173,187,C,r=15); logo('Symbol-On-Dark',P+29,430,114,114);label('SYMBOL',P+17,574,M)
box(P+190,411,173,187,K,r=15);img('02-App-Icons/Tori-PWA-512.png',P+222,430,111,111);label('APP ICON',P+207,574,D)
box(P+380,411,184,187,R,r=15)
dot(P+472,486,51,C)
img('03-Social/Tori-Social-Avatar-512.png',P+430,444,84,84)
label('SOCIAL AVATAR',P+396,574,M)
block('Clear space and size','Leave at least one lime-dot diameter of space around the artwork. Start with a wordmark width of 96 px on screen and use the symbol below that size. Check the dot at the actual size.',P,630,270)
block('Do not','Never retype or stretch the wordmark, move or enlarge the dot, or use busy backgrounds. Use the supplied mono artwork for one-color output.',P+299,630,265)
mixline('Use the wordmark in headers and campaign layouts; use the symbol for small UI and platform avatars. SVG is the master, PNG is the fallback.',P,773)
c.showPage()

# 04 / palette
page(4,'Color system')
title('One green per screen.','Lime leads on charcoal. A deeper green does the job on light surfaces. Neutral surfaces carry the rest.')
sw=[('Charcoal',C,O,'Dark canvas'),('Raised charcoal',R,O,'Dark cards / selection'),('Cream',K,C,'Light canvas'),('Soft white',O,C,'Light surfaces / text on dark'),('Lime',L,C,'Dark actions / focus'),('Deep green',G,O,'Light actions / focus')]
for i,(name,v,fg,role) in enumerate(sw):
    x=P+(i%3)*192; y=222+(i//3)*110
    box(x,y,180,100,v,LINE if v in [K,O] else None,r=11)
    txt(name,x+12,y+12,14,'B',fg);txt(v,x+12,y+37,12,'B',fg)
    para(role,x+12,y+62,156,11,15,fg)
box(P,458,IN,121,C,r=15); label('Decision for the next app pass',P+18,478,L)
para('Replace the olive highlight in dark mode with raised charcoal. Use a checkmark, underline or border for selection. Hover can change brightness slightly; don’t add a second green fill to the same screen.',P+18,505,IN-36,15,22,O)
label('Pairing checks',P,610)
row(645,'Charcoal on lime','14.79:1. Use for dark-mode primary buttons.')
row(691,'Soft white on deep green','4.56:1. Keep full opacity on light-mode buttons.')
row(737,'Deep green on cream','4.25:1. For small green text, use #426800 (5.88:1).')
mixline('Use charcoal text on lime. Soft white is body text on dark surfaces. Aim for at least 4.5:1 for normal text; these checks are not a full accessibility audit.',P,780,IN)
c.showPage()

# 05 / typography and composition
page(5,'Typography and layout')
title('Make it easy to read.','Sora gives headlines the geometry of the wordmark. Inter keeps posts and controls easy to read. The wordmark stays custom artwork.')
box(P,211,IN,178,C,r=15)
label('SORA 700  /  INTER 400',P+20,235,L)
txt('Jouw mensen.',P+20,268,50,'S',O)
txt('Volg wie jij kiest.',P+22,336,23,'I',O)
for d in [
(419,'Display','Sora 700 · 36–48 px · Campaign headlines and opening screens.'),
(468,'Page title','Sora 700 · 20–26 px · One per screen.'),
(517,'Section title','Sora 700 · 18–20 px · Major sections only.'),
(566,'Body','Inter 400 · 16 / 24 px · Posts, forms and explanations.'),
(615,'Labels and time','Inter 400–700 · 13 / 18 px · Buttons, fields and timestamps.')]:
    row(*d)
block('Spacing','Use a 4 px grid. Default to 16 px side gutters on mobile, 24 px between sections and at least 44 px for important tap targets.',P,700,254)
block('Composition','Start left aligned. Keep profiles, posts and forms uncluttered. If two things look like the primary action, make one secondary.',P+300,700,258)
c.showPage()

# 06 / product
page(6,'Product patterns',True)
title('The app, not the plumbing.','The same visual rules apply to onboarding, search and the feed.',True)

def phone(x,y,w,h,light=False):
    bg,fg,soft,stroke,card,primary,pfg=(O,C,D,LINE,K,G,O) if light else (C,O,M,LD,R,L,C)
    box(x,y,w,h,bg,stroke,23)
    logo('Wordmark-On-Light' if light else 'Wordmark-On-Dark',x+11,y+18,66,21)
    txt('Ontdekken' if light else 'Welkom bij Tori',x+86,y+20,11,'S',fg)
    line(x+12,y+52,x+w-12,y+52,stroke)
    if light:
        box(x+12,y+68,w-24,35,O,G,8);txt('Zoek mensen of onderwerpen',x+20,y+80,9,'I',fg)
        box(x+12,y+112,w-24,94,card,stroke,9)
        txt('Zoek mensen op Tori',x+22,y+125,10,'B',fg);line(x+20,y+151,x+w-20,y+151,stroke)
        txt('Zoek berichten op Tori',x+22,y+161,10,'I',fg)
        txt('Zoek op hashtag',x+22,y+184,10,'I',fg)
        box(x+12,y+229,w-24,55,O,stroke,9)
        dot(x+31,y+256,11,card)
        txt('Voorbeeldprofiel',x+49,y+246,9,'B',fg)
        box(x+w-64,y+244,43,23,primary,r=6);txt('Volg',x+w-53,y+250,8,'B',pfg)
    else:
        txt('Jouw mensen.',x+13,y+75,21,'S',fg);txt('Jouw feed.',x+13,y+103,21,'S',fg)
        para('Maak een account of log in om je mensen te volgen.',x+13,y+138,w-26,11,16,soft)
        box(x+12,y+194,w-24,36,primary,r=8);txt('Verder met e-mail',x+25,y+205,11,'B',pfg)
        box(x+12,y+240,w-24,36,card,stroke,8);txt('Verder met Google',x+25,y+251,11,'B',fg)
        txt('Je berichten zijn openbaar.',x+13,y+301,9,'I',soft)
phone(P,219,218,337);phone(P+346,219,218,337,True)
label('01  /  ONBOARDING • DARK',P,570,L);label('02  /  SEARCH • LIGHT',P+346,570,L)
block('Search and keyboard','Anchor suggestions below the field. When the keyboard opens, keep the field and the first results visible. Use spacing and borders before adding more color.',P,621,253,True)
block('Follow and feedback','Follow updates the same list. Use a neutral “Volgend” state with text, not green alone. Explain a failed action in one sentence without exposing technical details.',P+299,621,265,True)
para('Illustrative layouts, not screenshots. Keep public/private labels explicit. Don’t advertise background push or app-store availability before it has shipped.',P,765,IN,13,19,M)
c.showPage()

# 07 / social
page(7,'Social and sharing')
title('Share the live link.','Every card should feel like Tori even before someone taps it.')
box(P,215,IN,295,C,r=15)
img('03-Social/Tori-WhatsApp-Link-Card-1200x630.jpg',P+4,219,IN-8,287)
label('WHATSAPP / LINK CARD',P,527);mixline('1200 × 630 px. Use jointori.app, not a preview domain. No “web preview” label on launch artwork.',P,548)
img('03-Social/Tori-Clean-01-San-na-a-tori-3x4.png',P,592,126,166)
img('03-Social/Tori-Clean-02-Jouw-mensen-3x4.png',P+145,592,126,166)
block('Social posts','Use one thought per card. Keep the logo, headlines and faces comfortably away from the edge. Check the actual feed crop before publishing.',P+310,602,254)
mixline('Examples from the current Tori social kit. Square avatar: 512 × 512 px. Feed artwork shown: 1080 × 1440 px. Keep captions and key alt text outside the image.',P,780)
c.showPage()

# 08 / production handoff
page(8,'Launch checklist')
title('Before it goes out.','Use this page before shipping a screen, post, invitation or campaign.')
items=[
('01','Use the correct mark','Approved SVG. Equal gaps around the lime dot. Enough clear space and a clean small-size crop.'),
('02','Check both themes','One active green per screen. Test contrast on the actual surface, including hover, focus and disabled states.'),
('03','Check a real phone','Test with the keyboard up. Verify follow states, error copy and buttons at the size people will tap.'),
('04','Share the right URL','Use jointori.app and verify the card in a new message. Old messages may still show their old preview.'),
('05','Say only what’s ready','Public posts, latest-first following feed and the live signup methods. Don’t imply posts are private or that phone push has launched.')
]
for i,(n,h,b) in enumerate(items):
    y=213+91*i
    line(P,y-12,W-P,y-12)
    txt(n,P,y,16,'B',G);txt(h,P+46,y,17,'B')
    para(b,P+46,y+27,IN-46,14,19,D)
box(P,678,IN,115,K,r=13)
label('Editable production files',P+17,695)
para('Use the companion asset pack for SVGs, app icons, the live card, Sora, Inter and the proposed color tokens. The neutral-highlight rule is a guide decision; it has not been rolled into the live app.',P+17,721,IN-34,14,20,C)
[ref]=['https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html']
txt('Reference: W3C WCAG 2.2, minimum text contrast',P,812,10,'I',D)
c.linkURL(ref,(P,H-827,P+330,H-810),relative=0)
c.showPage()
c.save()
