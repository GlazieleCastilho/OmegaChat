# 4. GUIA DE DEPLOY E SEGURANÇA

## Deploy Backend (Dockerfile)

O uso de contêineres otimiza a orquestração com ferramentas como Kubernetes, permitindo escalonar o Go (para conexões websocket intensas) e o Node.js independentemente.

### Dockerfile (WebSockets - Go)
```dockerfile
FROM golang:1.20-alpine AS builder
WORKDIR /app
COPY go.mod go.sum ./
RUN go mod download
COPY . .
RUN go build -o websocket-server .

FROM alpine:latest
WORKDIR /root/
COPY --from=builder /app/websocket-server .
EXPOSE 8080
CMD ["./websocket-server"]
```

*Nota: Crie um `Dockerfile` similar para o Node.js usando a imagem `node:18-alpine`, instalando as dependências com `npm ci` e executando via `npm start`.*

---

## Estratégias de Moderação e Segurança (Prevenção de Fraudes e UGC)

Plataformas de chat anônimo enfrentam enormes desafios de moderação (nudez, bots, discursos de ódio). Ignorar isso pode resultar na remoção do seu app da App Store / Google Play e banimento do AdMob.

1.  **Proteção contra Bots (CAPTCHA / Rate Limiting):**
    *   **Rate Limit por IP:** Restrinja quantas salas um usuário pode criar ou pular (ex: no máximo 30 "next" por minuto). Use o próprio Redis para aplicar a lógica de Token Bucket ou limite de janela fixa.
    *   **App Attestation / reCAPTCHA Invisible:** Adicione validação no hand-shake do WebSocket.

2.  **Moderação de Conteúdo UGC (User-Generated Content):**
    *   **Filtro de Texto:** Integre dicionários de profanidade (ex: bibliotecas locais no backend Node.js) ou APIs de IA (Google Cloud Natural Language) para ocultar (censurar com `***`) ou banir usuários que usarem termos bloqueados.
    *   **Moderação em Vídeo/Imagem:** Se usar WebRTC para vídeo, é IMPRESCINDÍVEL ter inteligência artificial no cliente ou snapshots no servidor para detectar nudez ou violência (ex: Google Cloud Video Intelligence API).

3.  **Sistema de Denúncias (Report):**
    *   *Obrigatório pelas Lojas de App:* Crie um botão "Denunciar". Quando ativado, envie os últimos logs do chat (texto) e a assinatura da sala para um dashboard de moderação humana, e desconecte os usuários.

4.  **Diretrizes Cruciais do AdMob (Para evitar banimentos):**
    *   **Safe Area:** Nunca coloque o Banner sobrepondo o conteúdo da página, perto do botão "Enviar" ou "Next", nem na área de teclado virtual, para evitar *invalid clicks* (cliques acidentais). O App.tsx fornecido já joga o Banner para a *SafeArea* inferior e adiciona padding.
    *   **Ads Interstitials e a Experiência do Usuário (UX):** Não dispare anúncios Interstitial no meio de uma conversa ou quando o usuário não estiver esperando. A regra `a cada 5 skips` ("/next") é excelente porque ocorre em uma transição natural de tela/estado.
    *   **Conteúdo Adulto:** O Google AdMob tem tolerância zero para anúncios sendo exibidos em telas onde há pornografia. É sua responsabilidade garantir que as salas (especialmente de vídeo) sejam filtradas; caso contrário, os relatórios levarão à suspensão instantânea da sua conta AdSense/AdMob.
