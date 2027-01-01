# MediaMTX ↔ SocializeNow (v1.21.4)

Arquitetura: o OBS publica com a **chave secreta** em `live/<streamKey>`, e os
espectadores assistem pelo **id público** em `public/<liveId>/index.m3u8`. A
chave nunca aparece no browser. Uma ponte `ffmpeg` (só repasse, `-c copy`, sem
re-encode) liga os dois paths dentro do MediaMTX.

## Instalação na VPS

```bash
sudo cp mediamtx/on-online.sh mediamtx/on-offline.sh /usr/local/etc/mediamtx/
sudo chmod +x /usr/local/etc/mediamtx/on-online.sh /usr/local/etc/mediamtx/on-offline.sh
sudo cp mediamtx/live.env.example /usr/local/etc/mediamtx/live.env
sudo chmod 600 /usr/local/etc/mediamtx/live.env
sudo nano /usr/local/etc/mediamtx/live.env   # preencher (ver abaixo)
```

Pré-requisitos no host: `ffmpeg` instalado (`ffmpeg -version`). O app
SocializeNow corre na Vercel: o auth (`authHTTPAddress`) e os webhooks
(`API_BASE_URL` no `live.env`) apontam para
`https://socializenow-rho.vercel.app`. Não apontar para `127.0.0.1:3002`:
nessa porta responde o socket server, que devolve 404 e o MediaMTX recusa
a publicação com `failed to authenticate ... code 404`.

## Sincronizar segredos (3 valores, 2 ficheiros)

| `/usr/local/etc/mediamtx/live.env` | `.env` do app |
|---|---|
| `MEDIA_SECRET` | `MEDIA_SERVER_SECRET` (mesmo valor) |
| `MTMX_BRIDGE_USER` | `MTMX_BRIDGE_USER` (mesmo valor) |
| `MTMX_BRIDGE_PASS` | `MTMX_BRIDGE_PASS` (mesmo valor) |

## Configurar o mediamtx.yml

Fundir o bloco de [paths-config.yml](./paths-config.yml) no
`/usr/local/etc/mediamtx/mediamtx.yml` e reiniciar:

```bash
sudo systemctl restart mediamtx   # ou reiniciar o processo
```

Notas:

- Com `authMethod: http`, o bloco `authInternalUsers` fica inativo: todas as
  regras (publish com chave, leitura aberta em `public/*`, ponte com credencial)
  vivem no `POST /api/live/mtmx-auth`.
- `runOnOnlineRestart: true`: se o ffmpeg cair por erro transitório, o MediaMTX
  rearranca a ponte sozinho. Quando o OBS para, o MediaMTX manda SIGINT ao
  ffmpeg (não é preciso matar processos à mão).

## Nginx (HLS por HTTPS)

O app monta o player como `https://media.eliobrostech.site/public/{liveId}/index.m3u8`.
O nginx precisa de repassar esse prefixo ao HLS do MediaMTX (`:8888`):

```nginx
location /public/ {
  proxy_pass http://127.0.0.1:8888/public/;
  proxy_http_version 1.1;
}
```

(O `.m3u8` referencia os segmentos com URLs relativas, por isso o mesmo prefixo
serve a playlist e os `.ts`.)

## WHIP (câmera direto do browser)

O browser publica por WHIP no WebRTC do MediaMTX (`:8889`): a app monta
`https://media.eliobrostech.site/live/{streamKey}/whip` (ou o valor de
`NEXT_PUBLIC_LIVE_WHIP_TEMPLATE` na Vercel). O nginx tem de repassar esse
prefixo ao `:8889`, incluindo o URL de recurso devolvido no `Location`
(`POST`/`DELETE` no mesmo prefixo):

```nginx
location /live/ {
  proxy_pass http://127.0.0.1:8889;
  proxy_http_version 1.1;
}
```

A mídia em si não passa pelo nginx: vai por UDP direto ao MediaMTX.
Libertar `8889/udp` (e `8889/tcp`) na firewall da VPS e, se os candidatos
ICE não forem alcançáveis, definir no `mediamtx.yml`:

```yaml
webrtcAdditionalHosts: [media.eliobrostech.site]
```

## Fluxo completo

1. Streamer cria a live no app → recebe servidor RTMP + `streamKey`.
2. OBS (Transmissão → Personalizado): servidor `rtmp://media.eliobrostech.site/live`,
   chave = `streamKey` → path `live/<streamKey>`.
3. MediaMTX pergunta ao `mtmx-auth`: chave válida? waiting→live (auto-start) ou
   já live → `200` (qualquer outro caso → `401`, publicação recusada na hora).
4. `runOnOnline` chama `validate-key`, recebe o `liveId` e arranca o ffmpeg
   `live/<key>` → `public/<liveId>`.
5. Espectadores assistem `https://media.eliobrostech.site/public/<liveId>/index.m3u8`.
6. OBS para → `runOnOffline` chama `publish-done` → live `ended` + evento socket.

## Limitações conhecidas (MVP)

- Fim estrito: se o OBS cair e voltar em segundos, o `runOnOffline` do intervalo
  encerra a live e a reconexão é recusada (`ended`). Evolução futura: janela de
  tolerância no `publish-done`.
- Sem gravação: `playback` segue as mesmas regras de `read`, mas nada é gravado.
- `mtmx-auth` responde sem JWT (o MediaMTX não envia um): a segurança vem do
  conhecimento da chave/ponte. Chamadas sem chave válida recebem `401` e não
  produzem nenhum efeito.
