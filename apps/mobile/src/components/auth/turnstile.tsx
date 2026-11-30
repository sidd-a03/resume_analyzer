import { useMemo } from "react"
import { StyleSheet, View } from "react-native"
import { WebView, type WebViewMessageEvent } from "react-native-webview"

import { Text } from "@/components/ui/text"
import { turnstileSiteKey, webURL } from "@/lib/config"
import { useTheme } from "@/theme"

type TurnstileMessage = { type: "token"; token: string } | { type: "expired" | "error" | "interactive" }

type TurnstileProps = {
  onToken: (token: string | null) => void
  onInteractive?: () => void
}

/**
 * The API asks for a Cloudflare Turnstile token before starting Google/GitHub sign-in, same as the website.
 * React Native can't run the widget, so it runs in a small WebView whose page pretends to be served from the
 * website's origin (`baseUrl`), which the site key already allows. Remount it (change its `key`) for a fresh token.
 */
export function Turnstile({ onToken, onInteractive }: TurnstileProps) {
  const { scheme } = useTheme()

  const html = useMemo(
    () => `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1">
<script src="https://challenges.cloudflare.com/turnstile/v0/api.js?onload=onLoad&render=explicit" async defer></script>
<style>html,body{margin:0;background:transparent;overflow:hidden}#widget{width:100%;transform-origin:left top}</style>
</head><body><div id="widget"></div><script>
function send(m){window.ReactNativeWebView.postMessage(JSON.stringify(m))}
// Cloudflare never draws the widget narrower than 300px, so on a narrower screen it is shrunk to fit instead of cut off
function fit(){var w=window.innerWidth,el=document.getElementById('widget');
  if(w<300){el.style.width='300px';el.style.transform='scale('+(w/300)+')'}else{el.style.width='100%';el.style.transform=''}}
window.addEventListener('resize',fit);fit();
function onLoad(){turnstile.render('#widget',{
  sitekey:${JSON.stringify(turnstileSiteKey ?? "")},theme:'${scheme}',size:'flexible',
  callback:function(t){send({type:'token',token:t})},
  'expired-callback':function(){send({type:'expired'})},
  'error-callback':function(){send({type:'error'})},
  'before-interactive-callback':function(){send({type:'interactive'})}
})}
</script></body></html>`,
    [scheme],
  )

  if (!turnstileSiteKey) {
    return (
      <Text variant="small" tone="destructive" style={styles.center}>
        EXPO_PUBLIC_TURNSTILE_SITE_KEY is not set.
      </Text>
    )
  }

  function onMessage(event: WebViewMessageEvent) {
    const message = JSON.parse(event.nativeEvent.data) as TurnstileMessage
    if (message.type === "token") onToken(message.token)
    else if (message.type === "interactive") onInteractive?.()
    else onToken(null)
  }

  return (
    <View style={styles.frame}>
      <WebView
        source={{ html, baseUrl: webURL }}
        originWhitelist={["*"]}
        onMessage={onMessage}
        javaScriptEnabled
        scrollEnabled={false}
        style={styles.webview}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  frame: { height: 68, overflow: "hidden" },
  webview: { backgroundColor: "transparent" },
  center: { textAlign: "center" },
})
