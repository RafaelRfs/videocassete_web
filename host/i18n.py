"""Mensagens que o processo local devolve para a extensão, em português e inglês.

A extensão manda o idioma do navegador em cada mensagem ("lang": "pt-BR", "en-US"...). O host chama
set_lang() ao receber, e o worker, que roda separado do navegador, lê o idioma salvo no job.json.
"""
LANG = 'en'

MESSAGES = {
    'pt': {
        'cert_untrusted': 'o certificado HTTPS de {host} não é confiável para o sistema; o download foi recusado por segurança.',
        'http_429': 'o site recusou por excesso de pedidos (HTTP 429). Espere alguns minutos ou use menos conexões paralelas.',
        'http_429_one': 'o site recusou por excesso de pedidos (HTTP 429), mesmo com 1 conexão.{detail} Espere alguns minutos e clique em Retomar.',
        'http_auth': 'HTTP {code} em {url}: o servidor pediu login, o link expirou ou recusou o ritmo dos pedidos.{detail} '
                     'Deixe a página do vídeo aberta (e logada) e clique em Retomar: a extensão manda os cookies atualizados '
                     'e continua de onde parou. Se repetir, use "Gravar pela página".',
        'failed_after': 'falhou depois de {n} tentativas: {url}{detail}',
        'server_said': ' Resposta do servidor: "{reason}".',
        'youtube_internal': 'esse é um pedaço interno do YouTube; use o link da página do vídeo (youtube.com/watch?v=...).',
        'not_a_stream': 'esse link é uma página ou um texto, não um stream. Abra a página do vídeo, dê play e escolha o '
                        'stream na lista "Nesta aba"; ou cole o endereço do .m3u8/.mpd.',
        'not_video': 'o link não parece ser vídeo (tipo: {ctype})',
        'unknown': 'desconhecido',
        'live': 'transmissão ao vivo: esta versão só baixa vídeos completos (VOD)',
        'no_segments': 'playlist sem segmentos',
        'tpl_no_duration': 'SegmentTemplate sem duration nem SegmentTimeline',
        'mpd_no_period': 'MPD sem Period',
        'mpd_no_tracks': 'MPD sem faixas de vídeo ou áudio',
        'audio_only': 'só áudio',
        'drm': 'mídia criptografada com DRM (Widevine/PlayReady/FairPlay){detail}: o download direto não decripta DRM.',
        'service_ciphered': 'o serviço entregou os segmentos cifrados; eles não formam um vídeo. Use "Gravar pela página" '
                            'ou o botão Baixar do próprio site. Remover este item libera o espaço dos segmentos',
        'aes_needs_ffmpeg': 'este stream é criptografado (AES-128) e precisa do ffmpeg para decriptar. Instale com: {hint}',
        'ffmpeg_merge_failed': 'o ffmpeg falhou ao juntar: {err}',
        'ffmpeg_rec_failed': 'o ffmpeg falhou ao finalizar a gravação: {err}',
        'need_ytdlp': 'para baixar de YouTube, Instagram e Facebook instale o yt-dlp: {hint}',
        'yt_login': 'o site pediu login. Entre na sua conta neste navegador, abra o vídeo e tente de novo '
                    '(a extensão manda os cookies do site para o yt-dlp).',
        'yt_private': 'vídeo privado ou só para membros: entre com a conta que tem acesso e tente de novo.',
        'yt_unsupported': 'esse link não é de um vídeo que o yt-dlp reconheça. Use o link do post/reel/vídeo, '
                          'ou "Gravar" na lista de vídeos da página.',
        'yt_no_video': 'esse post não tem vídeo (só foto ou texto).',
        'yt_unknown': 'erro desconhecido',
        'nothing_recorded': 'nada foi gravado',
        'job_not_found': 'download não encontrado: {id}',
        'spawn_failed': 'não consegui iniciar o processo de download',
        'still_running': 'esse download ainda está rodando',
        'cancel_first': 'cancele o download antes de remover',
        'unknown_cmd': 'comando desconhecido: {cmd}',
        'rec_default_title': 'gravação',
        'rec_conn_closed': 'conexão com o navegador encerrada: salvo o que foi gravado',
        'cancelled_reason': 'cancelado',
        'cap_default_title': 'captura',
        'cap_waiting': 'esperando o player',
        'cap_ad_playing': 'anúncio tocando',
        'cap_ad_screen': 'anúncio na tela',
        'cap_no_data_yet': 'o player ainda não entregou dados',
        'cap_no_data': 'o player não entregou dados. Dê play no vídeo e tente de novo, ou use a gravação pela página',
        'cap_conn_closed': 'conexão com o navegador encerrada: salvo o que foi capturado',
        'cap_unusable': 'o player não entregou um vídeo utilizável. Dê play no vídeo e tente de novo, ou use a gravação pela página',
        'cap_other_quality': '{s} s em outra qualidade descartados ({kind})',
        'cap_ads_removed': '{s} s de anúncio removidos do meio do vídeo',
        'cap_needs_ffmpeg': 'a captura tem vídeo e áudio separados e precisa do ffmpeg para juntar. Instale com: {hint}',
        'ffmpeg_cap_failed': 'o ffmpeg falhou ao juntar a captura: {err}',
        'cap_partial': 'capturado {got} s de {dur} s: o resto não passou pelo player',
        'merging_tracks': 'juntando as faixas',
        'ssai_removed': '{n} segmentos de anúncio removidos ({s} s)',
        'ssai_interstitials': '{n} interstitial(s) de anúncio ignorados',
        'ssai_skipped': 'filtro de anúncio ignorado: removeria quase o vídeo inteiro',
        'dash_main_period': 'DASH com {n} períodos: baixado o principal ({s} s); {ads} de anúncio ignorado(s)',
        'post_converting': 'convertendo para {label}',
        'post_no_ffmpeg': 'conversão ignorada: sem ffmpeg',
        'post_unreadable': 'conversão ignorada: não deu para ler o vídeo',
        'post_already': 'o vídeo já tem {p}p ou menos: mantido o original',
        'post_failed': 'conversão falhou ({err}): mantido o original',
        'post_bigger': 'a conversão não reduziu o tamanho: mantido o original',
        'post_done': '{label}: {before} MB → {after} MB',
    },
    'en': {
        'cert_untrusted': 'the HTTPS certificate of {host} is not trusted by the system; the download was refused for safety.',
        'http_429': 'the site refused because of too many requests (HTTP 429). Wait a few minutes or use fewer parallel connections.',
        'http_429_one': 'the site refused because of too many requests (HTTP 429), even with 1 connection.{detail} Wait a few minutes and click Resume.',
        'http_auth': 'HTTP {code} on {url}: the server asked for login, the link expired or it refused the request rate.{detail} '
                     'Keep the video page open (and logged in) and click Resume: the extension sends fresh cookies '
                     'and continues where it stopped. If it happens again, use "Record from the page".',
        'failed_after': 'failed after {n} attempts: {url}{detail}',
        'server_said': ' Server response: "{reason}".',
        'youtube_internal': 'this is an internal YouTube chunk; use the video page link (youtube.com/watch?v=...).',
        'not_a_stream': 'this link is a page or text, not a stream. Open the video page, press play and pick the '
                        'stream under "In this tab"; or paste the .m3u8/.mpd address.',
        'not_video': 'the link does not look like a video (type: {ctype})',
        'unknown': 'unknown',
        'live': 'live stream: this version only downloads complete videos (VOD)',
        'no_segments': 'playlist without segments',
        'tpl_no_duration': 'SegmentTemplate without duration or SegmentTimeline',
        'mpd_no_period': 'MPD without Period',
        'mpd_no_tracks': 'MPD without video or audio tracks',
        'audio_only': 'audio only',
        'drm': 'media encrypted with DRM (Widevine/PlayReady/FairPlay){detail}: direct download does not decrypt DRM.',
        'service_ciphered': 'the service delivered ciphered segments; they do not form a video. Use "Record from the page" '
                            'or the site\'s own Download button. Removing this item frees the segments\' space',
        'aes_needs_ffmpeg': 'this stream is encrypted (AES-128) and needs ffmpeg to decrypt. Install it with: {hint}',
        'ffmpeg_merge_failed': 'ffmpeg failed to merge: {err}',
        'ffmpeg_rec_failed': 'ffmpeg failed to finish the recording: {err}',
        'need_ytdlp': 'to download from YouTube, Instagram and Facebook install yt-dlp: {hint}',
        'yt_login': 'the site asked for login. Sign in to your account in this browser, open the video and try again '
                    '(the extension sends the site cookies to yt-dlp).',
        'yt_private': 'private or members-only video: sign in with an account that has access and try again.',
        'yt_unsupported': 'yt-dlp does not recognize this link as a video. Use the post/reel/video link, '
                          'or "Record" in the page video list.',
        'yt_no_video': 'this post has no video (only photo or text).',
        'yt_unknown': 'unknown error',
        'nothing_recorded': 'nothing was recorded',
        'job_not_found': 'download not found: {id}',
        'spawn_failed': 'could not start the download process',
        'still_running': 'this download is still running',
        'cancel_first': 'cancel the download before removing it',
        'unknown_cmd': 'unknown command: {cmd}',
        'rec_default_title': 'recording',
        'rec_conn_closed': 'connection with the browser closed: saved what was recorded',
        'cancelled_reason': 'cancelled',
        'cap_default_title': 'capture',
        'cap_waiting': 'waiting for the player',
        'cap_ad_playing': 'ad playing',
        'cap_ad_screen': 'ad on screen',
        'cap_no_data_yet': 'the player has not sent any data yet',
        'cap_no_data': 'the player sent no data. Press play and try again, or record from the page',
        'cap_conn_closed': 'connection with the browser closed: saved what was captured',
        'cap_unusable': 'the player did not deliver a usable video. Press play and try again, or record from the page',
        'cap_other_quality': '{s} s in another quality dropped ({kind})',
        'cap_ads_removed': '{s} s of ads removed from the middle of the video',
        'cap_needs_ffmpeg': 'the capture has separate video and audio and needs ffmpeg to merge them. Install with: {hint}',
        'ffmpeg_cap_failed': 'ffmpeg failed to merge the capture: {err}',
        'cap_partial': 'captured {got} s of {dur} s: the rest never went through the player',
        'merging_tracks': 'merging the tracks',
        'ssai_removed': '{n} ad segments removed ({s} s)',
        'ssai_interstitials': '{n} ad interstitial(s) skipped',
        'ssai_skipped': 'ad filter skipped: it would remove almost the whole video',
        'dash_main_period': 'DASH with {n} periods: downloaded the main one ({s} s); {ads} ad period(s) skipped',
        'post_converting': 'converting to {label}',
        'post_no_ffmpeg': 'conversion skipped: no ffmpeg',
        'post_unreadable': 'conversion skipped: could not read the video',
        'post_already': 'the video is already {p}p or less: kept the original',
        'post_failed': 'conversion failed ({err}): kept the original',
        'post_bigger': 'the conversion did not reduce the size: kept the original',
        'post_done': '{label}: {before} MB → {after} MB',
    },
}


def normalize(lang):
    return 'pt' if str(lang or '').lower().startswith('pt') else 'en'


def set_lang(lang):
    global LANG
    LANG = normalize(lang)


def tr(key, **kw):
    text = MESSAGES[LANG].get(key) or MESSAGES['en'][key]
    return text.format(**kw) if kw else text
