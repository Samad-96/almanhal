// The map (Leaflet in a WebView, OpenStreetMap pictures). Works in Expo Go and needs no key.
import { useEffect, useMemo, useRef, useState } from 'react'
import { Linking, StyleProp, View, ViewStyle } from 'react-native'
import { WebView, type WebViewMessageEvent } from 'react-native-webview'
import { LEAFLET_CSS, LEAFLET_JS } from '../lib/leaflet'
import { kit } from '../lib/theme'
import { Tip } from './kit'

export interface Pin { id: string; name: string; lat: number; lng: number; now: boolean }
export interface Point { lat: number; lng: number }

/** Bees mostly forage within about 3 km of the hive. */
export const BEE_RADIUS_KM = 3
/** Syria, when nothing is saved yet */
const START = { lat: 34.9, lng: 37.6, zoom: 6 }

const PAGE = `<!DOCTYPE html><html dir="ltr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1">
<style>${LEAFLET_CSS}
html,body,#map{height:100%;margin:0;background:#E9E6DA}
.pin{display:flex;flex-direction:column;align-items:center}
.pin b{font:700 15px sans-serif;background:#fff;color:#111310;border-radius:12px;padding:6px 10px;white-space:nowrap;box-shadow:0 2px 8px #0004;direction:rtl}
.pin i{width:26px;height:26px;border-radius:50%;border:4px solid #fff;background:#6B6D65;box-shadow:0 2px 8px #0006;margin-top:4px}
.pin.now i{background:#F59E0B}.pin.on b{background:#111310;color:#fff}
.leaflet-control-zoom a{width:56px!important;height:56px!important;line-height:56px!important;font-size:30px!important}
.leaflet-control-attribution{font-size:12px}
</style></head><body><div id="map"></div><script>${LEAFLET_JS}</script><script>
const send=m=>window.ReactNativeWebView.postMessage(JSON.stringify(m));
const map=L.map('map',{zoomControl:false}).setView([${START.lat},${START.lng}],${START.zoom});
L.control.zoom({position:'topleft'}).addTo(map);
map.attributionControl.setPrefix(false);
const tiles=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© OpenStreetMap contributors'}).addTo(map);
let good=0,told=null;const net=ok=>{if(told!==ok){told=ok;send({type:'net',ok})}};
tiles.on('tileload',()=>{good++;net(true)});tiles.on('tileerror',()=>{if(!good)net(false)});
const layer=L.layerGroup().addTo(map);let fitted=false;
const esc=s=>{const d=document.createElement('div');d.textContent=s;return d.innerHTML};
window.show=(pins,on)=>{layer.clearLayers();
  for(const p of pins){const at=[p.lat,p.lng];
    if(p.now||p.id===on)L.circle(at,{radius:${BEE_RADIUS_KM * 1000},color:'#B45309',weight:2,fillColor:'#F59E0B',fillOpacity:.14,interactive:false}).addTo(layer);
    L.marker(at,{icon:L.divIcon({className:'',iconSize:[180,70],iconAnchor:[90,54],html:'<div class="pin'+(p.now?' now':'')+(p.id===on?' on':'')+'"><b>'+esc(p.name)+'</b><i></i></div>'}),zIndexOffset:p.id===on?2000:p.now?1000:0}).on('click',()=>send({type:'pin',id:p.id})).addTo(layer)}
  if(!fitted&&pins.length){fitted=true;const now=pins.filter(p=>p.now),v=now.length?now:pins;map.fitBounds(L.latLngBounds(v.map(p=>[p.lat,p.lng])).pad(.3),{maxZoom:12})}};
window.go=(lat,lng,z)=>map.setView([lat,lng],z);
map.on('click',()=>send({type:'pin',id:null}));
map.on('moveend',()=>{const c=map.getCenter().wrap();send({type:'center',lat:c.lat,lng:c.lng})});
send({type:'ready'});
</script></body></html>`

export function BeeMap({ pins, selected, onPin, onCenter, at, style }: {
  pins: Pin[]; selected?: string | null; onPin?: (id: string | null) => void; onCenter?: (p: Point) => void
  /** Moves the map there whenever it changes */
  at?: Point | null; style?: StyleProp<ViewStyle>
}) {
  const web = useRef<WebView>(null)
  const [ready,   setReady]   = useState(false)
  const [offline, setOffline] = useState(false)
  const source = useMemo(() => ({ html: PAGE }), [])
  const run = (js: string) => web.current?.injectJavaScript(`${js};true;`)

  useEffect(() => { if (ready) run(`show(${JSON.stringify(pins)},${JSON.stringify(selected ?? null)})`) }, [ready, pins, selected])
  useEffect(() => { if (ready && at) run(`go(${at.lat},${at.lng},13)`) }, [ready, at])

  function message(e: WebViewMessageEvent) {
    const m = JSON.parse(e.nativeEvent.data)
    if (m.type === 'ready') setReady(true)
    else if (m.type === 'net') setOffline(!m.ok)
    else if (m.type === 'pin') onPin?.(m.id)
    else if (m.type === 'center') onCenter?.({ lat: m.lat, lng: m.lng })
  }

  return (
    <View style={[{ flex: 1, backgroundColor: '#E9E6DA' }, style]}>
      <WebView ref={web} source={source} originWhitelist={['*']} onMessage={message} applicationNameForUserAgent="BeekeepingApp/1.0"
        setSupportMultipleWindows={false} overScrollMode="never" style={{ backgroundColor: '#E9E6DA' }}
        onRenderProcessGone={() => { setReady(false); web.current?.reload() }}
        onShouldStartLoadWithRequest={r => { if (/^https?:/.test(r.url)) { Linking.openURL(r.url); return false } return true }} />
      {offline && <View pointerEvents="none" style={{ position: 'absolute', left: 20, right: 20, top: '40%' }}><Tip>صورة الخريطة تحتاج إلى إنترنت. أماكنك محفوظة.</Tip></View>}
    </View>
  )
}
