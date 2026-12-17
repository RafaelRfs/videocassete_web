# Instruções do Claude Code — videocassete_web

## Missão
Extensão de navegador (Chrome/Chromium MV3) + host local em Python (Native Messaging, só stdlib) que baixa vídeo de streaming fora do navegador. Repo **público**: nada de dado pessoal, credencial, caminho da máquina do dono, URL de download real ou captura entra aqui.

## Fatos (as of 2026-12-17)
- Versão `2.1.0` (captura pelo player, anúncios e pós-processamento) no branch `feat/v2.1.0`; o `main` está na versão anterior.
- Instalação local do dono fica fora do repo (`%LOCALAPPDATA%\VideocasseteWeb\app`); `install.py` gera os arquivos do host com caminhos da máquina, e eles estão no `.gitignore`.

## Regras invioláveis
1. **Não contornar DRM nem mídia cifrada.**
2. **Repo público:** varrer segredos e dados pessoais antes de cada commit e push (chaves, tokens, e-mail, UDID, serial, caminhos como `C:\Users\...`, URLs reais de teste).
3. Testes (`tests/`) passando antes de commitar. Python só com stdlib.
4. Commit e push só com pedido do Rafa. Chame o dono de **Rafa**, responda em pt-BR.

## Links
- Repos irmãos (privados): `RafaelRfs/stream-downloader` (extensão antiga) e `RafaelRfs/stream-downloader-android`.
