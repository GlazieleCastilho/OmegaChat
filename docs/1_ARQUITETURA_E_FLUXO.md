# 1. ARQUITETURA E DESENHO DE FLUXO

## Topologia da Infraestrutura

A plataforma foi desenhada para ser altamente escalável e processar milhares de conexões concorrentes com baixa latência.

*   **API Gateway / Load Balancer:** Ponto de entrada (ex: Nginx ou AWS ALB). Roteia conexões WebSocket (`/ws`) para o cluster Go e chamadas HTTP (`/api`) para o cluster Node.js.
*   **Serviço de WebSockets (Golang):** Focado exclusivamente em manter as conexões abertas, fazer o relay de mensagens (texto/WebRTC signaling) via Redis Pub/Sub e gerenciar a presença. Em Go, o footprint de memória por conexão é mínimo.
*   **Serviço de Matching (Node.js + TypeScript):** Worker assíncrono que consome eventos do Redis, analisa as filas de usuários e os une em salas.
*   **Redis (State & Pub/Sub):** O coração da arquitetura. Armazena as filas, metadados das salas e interliga o Node.js e o Go via Pub/Sub.

## Algoritmo de Matching (Baixa Latência)

**1. Fila Global (Sem Tags)**
*   Estrutura: Redis `LIST` (`global_queue`).
*   Fluxo: Quando um usuário busca chat global, o sistema faz um `RPUSH` na lista. Um worker (Node.js) roda um `BLPOP` contínuo. Assim que dois usuários entram na lista, eles são removidos, um ID de sala é gerado e o worker publica um evento no Pub/Sub informando ambos do "match".

**2. Fila por Interesses (Com Tags)**
*   Estrutura: Redis `LIST` para cada tag (ex: `tag_queue:animes`, `tag_queue:games`) e um `SET` temporário mapeando quais tags o usuário está buscando.
*   Fluxo: O usuário envia suas tags. O sistema as ordena e tenta encontrar uma intersecção. Para simplificar e garantir $O(1)$ de tempo de matching, o worker insere o usuário nas listas das tags escolhidas. O primeiro "match" que ocorrer em qualquer uma dessas listas gera a sala. O usuário é então removido das filas das tags não utilizadas para evitar "ghost matches".
