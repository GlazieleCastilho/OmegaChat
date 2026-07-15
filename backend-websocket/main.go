package main

import (
	"context"
	"encoding/json"
	"fmt"
	"log"
	"net/http"
	"sync"

	"github.com/go-redis/redis/v8"
	"github.com/gorilla/websocket"
)

var ctx = context.Background()

var upgrader = websocket.Upgrader{
	CheckOrigin: func(r *http.Request) bool {
		return true // Configurar CORS em produção
	},
}

// ClientManager gerencia as conexões WebSocket ativas na instância atual
type ClientManager struct {
	clients map[string]*websocket.Conn
	mu      sync.RWMutex
}

var manager = &ClientManager{
	clients: make(map[string]*websocket.Conn),
}

var rdb *redis.Client

func initRedis() {
	rdb = redis.NewClient(&redis.Options{
		Addr: "localhost:6379", // Variável de ambiente em produção
	})
}

// ListenToMatches inscreve no Pub/Sub para receber notificações do Node.js
func ListenToMatches() {
	pubsub := rdb.Subscribe(ctx, "channel:matches")
	defer pubsub.Close()

	ch := pubsub.Channel()
	for msg := range ch {
		var data map[string]interface{}
		json.Unmarshal([]byte(msg.Payload), &data)

		if data["type"] == "ROOM_CREATED" {
			users := data["users"].([]interface{})
			roomId := data["roomId"].(string)

			manager.mu.RLock()
			// Envia notificação para os usuários se eles estiverem neste nó
			for _, u := range users {
				userId := u.(string)
				if conn, ok := manager.clients[userId]; ok {
					conn.WriteJSON(map[string]interface{}{
						"type":   "MATCH_FOUND",
						"roomId": roomId,
					})
				}
			}
			manager.mu.RUnlock()
		}
	}
}

func handleWebSocket(w http.ResponseWriter, r *http.Request) {
	userId := r.URL.Query().Get("userId")
	if userId == "" {
		http.Error(w, "userId é obrigatório", http.StatusBadRequest)
		return
	}

	conn, err := upgrader.Upgrade(w, r, nil)
	if err != nil {
		log.Println("Upgrade error:", err)
		return
	}
	defer conn.Close()

	manager.mu.Lock()
	manager.clients[userId] = conn
	manager.mu.Unlock()

	defer func() {
		manager.mu.Lock()
		delete(manager.clients, userId)
		manager.mu.Unlock()
		// Lidar com limpeza de sala/desconexão via "/next"
		rdb.Publish(ctx, "channel:disconnects", userId)
	}()

	for {
		_, message, err := conn.ReadMessage()
		if err != nil {
			break
		}

		var msg map[string]interface{}
		json.Unmarshal(message, &msg)

		switch msg["type"] {
		case "CHAT_MESSAGE", "WEBRTC_SIGNAL":
			// Roteia mensagem para a sala/parceiro usando Redis Pub/Sub
			roomId := msg["roomId"].(string)
			payload, _ := json.Marshal(msg)
			rdb.Publish(ctx, fmt.Sprintf("room:%s", roomId), payload)

		case "NEXT":
			// Processo de pular de chat
			roomId := msg["roomId"].(string)
			rdb.Publish(ctx, fmt.Sprintf("room:%s:events", roomId), `{"type": "PARTNER_SKIPPED"}`)
			// Adiciona o usuário de volta na fila correspondente
			rdb.Set(ctx, fmt.Sprintf("waiting:%s", userId), "1", 0)
			if tags, ok := msg["tags"].([]interface{}); ok && len(tags) > 0 {
				for _, tag := range tags {
					rdb.RPush(ctx, fmt.Sprintf("queue:tag:%v", tag), userId)
				}
			} else {
				rdb.RPush(ctx, "queue:global", userId)
			}
		}
	}
}

func main() {
	initRedis()
	go ListenToMatches()

	http.HandleFunc("/ws", handleWebSocket)
	fmt.Println("🚀 WebSocket Server (Go) rodando na porta 8080...")
	log.Fatal(http.ListenAndServe(":8080", nil))
}
