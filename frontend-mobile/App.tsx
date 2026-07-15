import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  SafeAreaView,
  KeyboardAvoidingView,
  Platform,
  FlatList,
  Modal,
} from 'react-native';
import {
  BannerAd,
  BannerAdSize,
  TestIds,
  InterstitialAd,
  AdEventType,
} from 'react-native-google-mobile-ads';

// Em produção, substituir TestIds pelos IDs reais fornecidos pelo AdMob
const adUnitBanner = __DEV__ ? TestIds.BANNER : 'ca-app-pub-xxxxxxxxxxxxx/yyyyyyyyyy';
const adUnitInterstitial = __DEV__ ? TestIds.INTERSTITIAL : 'ca-app-pub-xxxxxxxxxxxxx/zzzzzzzzzz';

const interstitial = InterstitialAd.createForAdRequest(adUnitInterstitial, {
  keywords: ['chat', 'social', 'dating'],
});

interface Message {
  id: string;
  sender: 'me' | 'stranger';
  text: string;
}

export default function ChatScreen() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [inputText, setInputText] = useState('');
  const [tagInput, setTagInput] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [isConnected, setIsConnected] = useState(false);
  const [reportModalVisible, setReportModalVisible] = useState(false);
  const [messageToReport, setMessageToReport] = useState<string | null>(null);
  const skipCount = useRef(0);
  const ws = useRef<WebSocket | null>(null);
  const flatListRef = useRef<FlatList>(null);

  // Inicializa o Interstitial Ad
  useEffect(() => {
    const unsubscribeLoaded = interstitial.addAdEventListener(AdEventType.LOADED, () => {
      console.log('Interstitial Ad carregado.');
    });

    const unsubscribeClosed = interstitial.addAdEventListener(AdEventType.CLOSED, () => {
      console.log('Interstitial Ad fechado.');
      interstitial.load(); // Carrega o próximo anúncio em background
    });

    interstitial.load();

    return () => {
      unsubscribeLoaded();
      unsubscribeClosed();
    };
  }, []);

  const handleAddTag = () => {
    const newTag = tagInput.trim().toLowerCase();
    if (newTag && !tags.includes(newTag)) {
      setTags([...tags, newTag]);
    }
    setTagInput('');
  };

  const removeTag = (tagToRemove: string) => {
    setTags(tags.filter(t => t !== tagToRemove));
  };

  const handleNext = () => {
    // Incrementa contador de pulos ("/next")
    skipCount.current += 1;

    if (skipCount.current % 5 === 0 && interstitial.loaded) {
      interstitial.show();
    }

    // Desconecta atual e avisa backend
    if (ws.current) {
      ws.current.send(JSON.stringify({ type: 'NEXT', tags }));
    }
    
    setMessages([]);
    setIsConnected(false);
    setIsSearching(true);
    
    // UI Local: Fake timer simulando reconexão rápida. 
    // Na prática, o evento "MATCH_FOUND" é quem tira do estado de searching.
    setTimeout(() => {
      setIsSearching(false);
      setIsConnected(true);
      setMessages([{ id: Date.now().toString(), sender: 'stranger', text: 'Stranger connected.' }]);
    }, 1500);
  };

  const sendMessage = () => {
    if (!inputText.trim()) return;

    const newMessage: Message = { id: Date.now().toString(), sender: 'me', text: inputText };
    setMessages((prev) => [...prev, newMessage]);
    
    if (ws.current) {
      ws.current.send(JSON.stringify({ type: 'CHAT_MESSAGE', text: inputText }));
    }
    
    setInputText('');
  };

  const handleReportMessage = (messageId: string) => {
    setMessageToReport(messageId);
    setReportModalVisible(true);
  };

  const confirmReport = () => {
    // TODO: Send report to backend
    console.log(`Reported message ID: ${messageToReport}`);
    setReportModalVisible(false);
    setMessageToReport(null);
  };

  const renderMessage = ({ item }: { item: Message }) => {
    if (item.sender === 'stranger' && item.text === 'Stranger connected.') {
      return (
        <View style={styles.systemMessageContainer}>
          <Text style={styles.systemLabel}>System</Text>
          <Text style={styles.systemMessage}>You&apos;re now chatting with a random stranger. Say hi!</Text>
        </View>
      );
    }
    return (
      <View style={[styles.messageWrapper, item.sender === 'me' ? styles.myMessageWrapper : styles.strangerMessageWrapper]}>
        <View style={[styles.senderLabelContainer, item.sender === 'me' ? styles.myLabelContainer : styles.strangerLabelContainer]}>
          <Text style={[styles.senderLabel, item.sender === 'me' ? styles.myLabel : styles.strangerLabel]}>
            {item.sender === 'me' ? 'You' : 'Stranger'}
          </Text>
          {item.sender === 'stranger' && (
            <TouchableOpacity onPress={() => handleReportMessage(item.id)} style={styles.reportButton}>
              <Text style={styles.reportText}>Flag</Text>
            </TouchableOpacity>
          )}
        </View>
        <View style={[styles.messageBubble, item.sender === 'me' ? styles.myMessage : styles.strangerMessage]}>
          <Text style={[styles.messageText, item.sender === 'me' ? styles.myMessageText : styles.strangerMessageText]}>
            {item.text}
          </Text>
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <View style={styles.headerLogoContainer}>
          <View style={styles.headerIcon}>
            <View style={styles.headerIconInner} />
          </View>
          <Text style={styles.headerTitle}>OMEGA<Text style={styles.headerTitleHighlight}>CHAT</Text></Text>
        </View>
        <View style={styles.headerStatusContainer}>
          <View style={styles.statusDot} />
          <Text style={styles.statusText}>Online</Text>
        </View>
      </View>

      <View style={styles.tagInputContainer}>
        <Text style={styles.tagLabel}>Interests (optional):</Text>
        <TextInput
          style={styles.tagInput}
          placeholder="e.g. anime, tech..."
          placeholderTextColor="#737373"
          value={tagInput}
          onChangeText={setTagInput}
          onSubmitEditing={handleAddTag}
          returnKeyType="done"
        />
        {tags.length > 0 && (
          <View style={styles.tagsWrapper}>
            {tags.map((tag, index) => (
              <TouchableOpacity key={index} onPress={() => removeTag(tag)} style={styles.tagItem}>
                <Text style={styles.tagText}>{tag}</Text>
                <Text style={styles.tagRemove}>×</Text>
              </TouchableOpacity>
            ))}
          </View>
        )}
      </View>

      <View style={styles.chatContainer}>
        {isSearching ? (
          <View style={styles.centerBox}>
            <View style={styles.spinner} />
            <Text style={styles.searchingText}>Searching for match...</Text>
          </View>
        ) : (
          <FlatList
            ref={flatListRef}
            data={messages}
            keyExtractor={(item) => item.id}
            renderItem={renderMessage}
            contentContainerStyle={styles.messageList}
            onContentSizeChange={() => flatListRef.current?.scrollToEnd({ animated: true })}
            onLayout={() => flatListRef.current?.scrollToEnd({ animated: true })}
          />
        )}
      </View>

      <KeyboardAvoidingView 
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'} 
        style={styles.inputArea}
      >
        <TouchableOpacity style={styles.stopButton} onPress={handleNext}>
          <Text style={styles.stopButtonText}>NEXT</Text>
        </TouchableOpacity>

        <TextInput
          style={styles.input}
          placeholder="Write a message..."
          placeholderTextColor="#737373"
          value={inputText}
          onChangeText={setInputText}
          editable={isConnected}
          onSubmitEditing={sendMessage}
        />

        <TouchableOpacity style={styles.sendButton} onPress={sendMessage} disabled={!isConnected || !inputText.trim()}>
          <Text style={styles.sendButtonText}>Send</Text>
        </TouchableOpacity>
      </KeyboardAvoidingView>

      {/* Banner Adaptativo (AdMob) */}
      <View style={styles.adContainer}>
        <BannerAd
          unitId={adUnitBanner}
          size={BannerAdSize.ANCHORED_ADAPTIVE_BANNER}
          requestOptions={{
            requestNonPersonalizedAdsOnly: true,
          }}
        />
      </View>

      {/* Report Modal */}
      <Modal
        animationType="fade"
        transparent={true}
        visible={reportModalVisible}
        onRequestClose={() => setReportModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Report Content</Text>
            <Text style={styles.modalText}>Are you sure you want to flag this message as inappropriate? Our moderation team will review it.</Text>
            <View style={styles.modalActions}>
              <TouchableOpacity style={styles.modalCancelButton} onPress={() => setReportModalVisible(false)}>
                <Text style={styles.modalCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.modalConfirmButton} onPress={confirmReport}>
                <Text style={styles.modalConfirmText}>Report</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0a0a0a' },
  header: { height: 64, borderBottomWidth: 1, borderColor: 'rgba(255,255,255,0.05)', backgroundColor: 'rgba(0,0,0,0.4)', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20 },
  headerLogoContainer: { flexDirection: 'row', alignItems: 'center' },
  headerIcon: { width: 24, height: 24, backgroundColor: '#ea580c', borderRadius: 6, justifyContent: 'center', alignItems: 'center', marginRight: 8, shadowColor: '#ea580c', shadowOffset: { width: 0, height: 0 }, shadowOpacity: 0.4, shadowRadius: 10, elevation: 5 },
  headerIconInner: { width: 10, height: 10, borderWidth: 2, borderColor: '#FFF', borderRadius: 5 },
  headerTitle: { fontSize: 20, fontWeight: '900', color: '#FFF', letterSpacing: -0.5 },
  headerTitleHighlight: { color: '#f97316' },
  headerStatusContainer: { flexDirection: 'row', alignItems: 'center' },
  statusDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#22c55e', marginRight: 6, shadowColor: '#22c55e', shadowOffset: { width: 0, height: 0 }, shadowOpacity: 0.8, shadowRadius: 5, elevation: 3 },
  statusText: { fontSize: 12, fontWeight: '600', color: '#e5e5e5' },
  
  tagInputContainer: { padding: 16, backgroundColor: '#171717', borderBottomWidth: 1, borderColor: 'rgba(255,255,255,0.05)' },
  tagLabel: { fontSize: 10, fontWeight: 'bold', color: '#737373', textTransform: 'uppercase', letterSpacing: 1, marginBottom: 8 },
  tagInput: { height: 40, borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)', borderRadius: 8, paddingHorizontal: 12, backgroundColor: '#0a0a0a', color: '#FFF', fontSize: 13 },
  tagsWrapper: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 12, gap: 8 },
  tagItem: { flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(234,88,12,0.1)', borderWidth: 1, borderColor: 'rgba(234,88,12,0.2)', borderRadius: 6, paddingHorizontal: 8, paddingVertical: 4 },
  tagText: { fontSize: 10, color: '#f97316', fontWeight: 'bold', marginRight: 6, letterSpacing: 0.5, textTransform: 'uppercase' },
  tagRemove: { fontSize: 14, color: '#f97316', fontWeight: 'bold', lineHeight: 14 },

  chatContainer: { flex: 1, backgroundColor: '#0a0a0a' },
  centerBox: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  spinner: { width: 40, height: 40, borderRadius: 20, borderWidth: 4, borderColor: 'rgba(249,115,22,0.2)', borderTopColor: '#f97316', marginBottom: 16 },
  searchingText: { fontSize: 16, color: '#a3a3a3', fontWeight: '500' },
  
  messageList: { padding: 16, paddingBottom: 24, gap: 16 },
  
  systemMessageContainer: { marginBottom: 16, alignItems: 'flex-start' },
  systemLabel: { fontSize: 10, fontWeight: 'bold', color: '#737373', marginBottom: 4 },
  systemMessage: { fontSize: 12, lineHeight: 18, color: '#60a5fa', backgroundColor: 'rgba(59,130,246,0.05)', padding: 12, borderRadius: 12, borderWidth: 1, borderColor: 'rgba(59,130,246,0.1)' },
  
  messageWrapper: { marginBottom: 16 },
  myMessageWrapper: { alignItems: 'flex-end' },
  strangerMessageWrapper: { alignItems: 'flex-start' },
  
  senderLabelContainer: { flexDirection: 'row', alignItems: 'center', marginBottom: 4, gap: 8 },
  myLabelContainer: { justifyContent: 'flex-end' },
  strangerLabelContainer: { justifyContent: 'flex-start' },
  senderLabel: { fontSize: 10, fontWeight: 'bold' },
  myLabel: { color: '#737373' },
  strangerLabel: { color: '#f97316' },
  reportButton: { backgroundColor: 'rgba(239,68,68,0.1)', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4, borderWidth: 1, borderColor: 'rgba(239,68,68,0.2)' },
  reportText: { color: '#ef4444', fontSize: 9, fontWeight: 'bold', textTransform: 'uppercase' },
  
  messageBubble: { padding: 12, borderWidth: 1, maxWidth: '85%' },
  myMessage: { backgroundColor: 'rgba(255,255,255,0.1)', borderColor: 'rgba(255,255,255,0.1)', borderRadius: 16, borderTopRightRadius: 2 },
  strangerMessage: { backgroundColor: '#171717', borderColor: 'rgba(255,255,255,0.05)', borderRadius: 16, borderTopLeftRadius: 2 },
  
  messageText: { fontSize: 14, lineHeight: 20 },
  myMessageText: { color: '#FFF' },
  strangerMessageText: { color: '#e5e5e5' },
  
  inputArea: { flexDirection: 'row', padding: 16, borderTopWidth: 1, borderColor: 'rgba(255,255,255,0.05)', alignItems: 'center', backgroundColor: 'rgba(0,0,0,0.2)' },
  stopButton: { paddingHorizontal: 16, paddingVertical: 12, backgroundColor: '#ea580c', borderRadius: 12, marginRight: 12, borderWidth: 1, borderColor: 'rgba(234,88,12,0.3)', shadowColor: '#ea580c', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.2, shadowRadius: 8, elevation: 4 },
  stopButtonText: { fontWeight: '900', color: '#FFF', fontSize: 12, letterSpacing: 1 },
  
  input: { flex: 1, height: 44, borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)', borderRadius: 12, paddingHorizontal: 16, backgroundColor: '#171717', color: '#FFF', fontSize: 14 },
  sendButton: { marginLeft: 12, padding: 12 },
  sendButtonText: { fontWeight: 'bold', color: '#f97316' },
  
  adContainer: { alignItems: 'center', justifyContent: 'center', paddingBottom: Platform.OS === 'ios' ? 0 : 10, backgroundColor: '#000', borderTopWidth: 1, borderColor: 'rgba(255,255,255,0.05)' },

  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'center', alignItems: 'center', padding: 20 },
  modalContent: { backgroundColor: '#171717', borderRadius: 16, padding: 24, width: '100%', maxWidth: 400, borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)', shadowColor: '#000', shadowOffset: { width: 0, height: 10 }, shadowOpacity: 0.5, shadowRadius: 20, elevation: 10 },
  modalTitle: { fontSize: 18, fontWeight: 'bold', color: '#FFF', marginBottom: 12 },
  modalText: { fontSize: 14, color: '#a3a3a3', lineHeight: 20, marginBottom: 24 },
  modalActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 12 },
  modalCancelButton: { paddingHorizontal: 16, paddingVertical: 10, borderRadius: 8, backgroundColor: 'transparent' },
  modalCancelText: { color: '#a3a3a3', fontWeight: 'bold', fontSize: 14 },
  modalConfirmButton: { paddingHorizontal: 16, paddingVertical: 10, borderRadius: 8, backgroundColor: '#ef4444' },
  modalConfirmText: { color: '#FFF', fontWeight: 'bold', fontSize: 14 },
});


