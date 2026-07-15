import Redis from 'ioredis';
import { v4 as uuidv4 } from 'uuid';

const redis = new Redis(process.env.REDIS_URL || 'redis://localhost:6379');
const pubsub = new Redis(process.env.REDIS_URL || 'redis://localhost:6379');

interface MatchRequest {
  userId: string;
  tags?: string[];
}

async function startGlobalMatcher() {
  console.log('🚀 Iniciando Global Matcher Worker...');
  
  while (true) {
    try {
      // Bloqueia até ter 2 usuários na fila global
      const user1 = await redis.blpop('queue:global', 0);
      const user2 = await redis.blpop('queue:global', 0);

      if (user1 && user2) {
        createRoom(user1[1], user2[1]);
      }
    } catch (error) {
      console.error('Erro no matcher global:', error);
    }
  }
}

async function startTagMatcher(tag: string) {
  console.log(`🚀 Iniciando Tag Matcher Worker para a tag: ${tag}...`);
  
  while (true) {
    try {
      const user1 = await redis.blpop(`queue:tag:${tag}`, 0);
      const user2 = await redis.blpop(`queue:tag:${tag}`, 0);

      if (user1 && user2) {
        // Verifica se ambos ainda estão aguardando (podem ter dado match em outra tag)
        const isUser1Valid = await redis.get(`waiting:${user1[1]}`);
        const isUser2Valid = await redis.get(`waiting:${user2[1]}`);

        if (isUser1Valid && isUser2Valid) {
          createRoom(user1[1], user2[1]);
        } else {
          // Re-insere o usuário válido (se houver) de volta na fila
          if (isUser1Valid) await redis.rpush(`queue:tag:${tag}`, user1[1]);
          if (isUser2Valid) await redis.rpush(`queue:tag:${tag}`, user2[1]);
        }
      }
    } catch (error) {
      console.error(`Erro no matcher da tag ${tag}:`, error);
    }
  }
}

async function createRoom(userId1: string, userId2: string) {
  const roomId = uuidv4();
  
  // Marca usuários como 'em chat' e remove status de waiting
  await redis.del(`waiting:${userId1}`);
  await redis.del(`waiting:${userId2}`);
  
  await redis.set(`room:${roomId}:users`, JSON.stringify([userId1, userId2]));
  await redis.set(`user:${userId1}:room`, roomId);
  await redis.set(`user:${userId2}:room`, roomId);

  // Notifica o cluster de WebSockets para avisar os clientes
  const payload = JSON.stringify({
    type: 'ROOM_CREATED',
    roomId,
    users: [userId1, userId2]
  });

  await pubsub.publish('channel:matches', payload);
  console.log(`✅ Sala ${roomId} criada para ${userId1} e ${userId2}`);
}

// Inicia os processos de background
startGlobalMatcher();
// Na prática, as filas de tags são instanciadas dinamicamente via um gerenciador.
startTagMatcher('animes');
startTagMatcher('games');
