"""Compare the app WebView's screen bounds with Android's status-bar source."""
import json, urllib.request, tempfile
from pathlib import Path
from PIL import Image
from websocket import create_connection
import re
import subprocess
import time
import xml.etree.ElementTree as ET

def shell(*args):
    return subprocess.check_output(['adb','shell',*args], text=True)

def verify():
    display=shell('dumpsys','window','displays')
    lines=[line for line in display.splitlines() if 'type=statusBars' in line and 'visible=true' in line]
    frames=[re.search(r'frame=\[(\d+),(\d+)\]\[(\d+),(\d+)\]',line) for line in lines]
    bottom=max(int(frame[4]) for frame in frames if frame and int(frame[2])==0)
    shell('uiautomator','dump','/sdcard/insets.xml')
    root=ET.fromstring(shell('cat','/sdcard/insets.xml'))
    web=next(n for n in root.iter('node') if n.get('class')=='android.webkit.WebView')
    top=int(re.findall(r'\d+',web.get('bounds'))[1])
    assert bottom>0 and top>=bottom,(bottom,top)
    print(f'Statusleiste endet bei {bottom}px, WebView beginnt bei {top}px.')
    return bottom

shell('settings','put','system','accelerometer_rotation','0')
try:
    for rotation in ('0','1'):
        shell('settings','put','system','user_rotation',rotation)
        time.sleep(2)
        bottom=verify()
        page=json.load(urllib.request.urlopen('http://localhost:19222/json/list'))[0]
        ws=create_connection(page['webSocketDebuggerUrl'], suppress_origin=True)
        try:
            for mode in ('dark','light','system'):
                expr=f"(()=>{{const s=document.querySelector('#appearance');s.value='{mode}';s.dispatchEvent(new Event('change'));return true}})()"
                ws.send(json.dumps({'id':1,'method':'Runtime.evaluate','params':{'expression':expr}}))
                assert json.loads(ws.recv())['result']['result']['value']
                time.sleep(.5)
                with tempfile.TemporaryDirectory() as tmp:
                    image=Path(tmp)/'display.png'
                    subprocess.run(['adb','emu','screenrecord','screenshot',str(image)],check=True)
                    with Image.open(image) as shot:
                        image=shot.convert('RGB')
                        # The emulator console captures the device's natural framebuffer.
                        if rotation=='1' and image.height>image.width:
                            image=image.transpose(Image.Transpose.ROTATE_90)
                        bar=image.crop((0,0,image.width,bottom))
                        bg=sum(max(abs(p[i]-c) for i,c in enumerate((25,40,49)))<12 for p in bar.getdata())
                        assert bg>bar.width*bar.height*.45,(mode,bar.getpixel((bar.width//2,bottom//2)),bg)
                        for x in (0,bar.width*2//3):
                            icons=bar.crop((x,0,x+bar.width//3,bottom))
                            assert sum(min(pixel)>175 for pixel in icons.getdata())>10,(mode,x)
                    print('Helle Systemsymbole auf dunklem Hintergrund geprüft:',mode,rotation)
        finally:
            ws.close()
finally:
    shell('settings','put','system','user_rotation','0')
    time.sleep(2)
