import React from 'react';
import { View, Text, TouchableOpacity, FlatList, StyleSheet, Alert } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

export default function RecordingList({ 
  data = [], 
  onPlay = () => {}, 
  onDelete = () => {}, 
  currentPlayingUri = null 
}) {
  
  function formatDuration(seconds) {
    if (!seconds || seconds === 0) return '0:00';
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  }

  function formatFileSize(bytes) {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
  }

  function handleDelete(item) {
    Alert.alert(
      'Delete Recording',
      `Are you sure you want to delete "${item.name}"?`,
      [
        { text: 'Cancel', style: 'cancel' },
        { 
          text: 'Delete', 
          style: 'destructive',
          onPress: () => onDelete(item)
        }
      ]
    );
  }

  function renderEmpty() {
    return (
      <View style={styles.emptyContainer}>
        <Ionicons name="mic" size={80} color="#ccc" />
        <Text style={styles.emptySubtext}>No recordings yet</Text>
        <Text style={styles.emptyHint}>Tap "Record" to start your first recording</Text>
      </View>
    );
  }

  return (
    <FlatList
      data={data}
      keyExtractor={item => item.id}
      showsVerticalScrollIndicator={false}
      ListEmptyComponent={renderEmpty}
      renderItem={({ item, index }) => (
        <View style={[
          styles.row,
          currentPlayingUri === item.uri && styles.playingRow
        ]}>
          <View style={styles.indexContainer}>
            <Text style={styles.indexText}>{index + 1}</Text>
          </View>
          
          <View style={styles.contentContainer}>
            <Text numberOfLines={1} style={styles.name}>
              {item.name}
            </Text>
            <View style={styles.metaRow}>
              <Text style={styles.meta}>
                {formatFileSize(item.size)}
              </Text>
              {item.duration > 0 && (
                <>
                  <Text style={styles.metaSeparator}>•</Text>
                  <Text style={styles.meta}>
                    {formatDuration(item.duration)}
                  </Text>
                </>
              )}
              <Text style={styles.metaSeparator}>•</Text>
              <Text style={styles.meta}>
                {new Date(item.createdAt).toLocaleDateString()}
              </Text>
            </View>
          </View>
          
          <View style={styles.buttonsContainer}>



                <TouchableOpacity 
              style={[
                styles.btn, 
                styles.playBtn,
                currentPlayingUri === item.uri && styles.playingBtn
              ]} 
              onPress={() => onPlay(item)}
            >
              <Ionicons 
                name={currentPlayingUri === item.uri ? "pause" : "play"} 
                size={18} 
                color="#fff" 
              />
            </TouchableOpacity>
            <TouchableOpacity 
              style={[styles.btn, styles.deleteBtn]} 
              onPress={() => handleDelete(item)}
            >
              <Ionicons name="trash" size={18} color="#fff" />
            </TouchableOpacity>
            
        
          </View>
        </View>
      )}
    />
  );
}

const styles = StyleSheet.create({
  row: { 
    flexDirection: 'row', 
    alignItems: 'center', 
    paddingVertical: 12, 
    paddingHorizontal: 12, 
    backgroundColor: '#fff', 
    borderRadius: 8, 
    marginBottom: 8,
    elevation: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2
  },
  playingRow: {
    backgroundColor: '#e8f5e8',
    borderLeftWidth: 4,
    borderLeftColor: '#4CAF50'
  },
  indexContainer: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#f0f0f0',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12
  },
  indexText: {
    fontWeight: '600',
    color: '#666',
    fontSize: 12
  },
  contentContainer: {
    flex: 1,
    marginRight: 8
  },
  name: { 
    fontWeight: '600',
    fontSize: 16,
    color: '#333',
    marginBottom: 4
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center'
  },
  meta: { 
    color: '#666', 
    fontSize: 12
  },
  metaSeparator: {
    color: '#ccc',
    marginHorizontal: 6,
    fontSize: 12
  },
  buttonsContainer: {
    flexDirection: 'row',
    alignItems: 'center'
  },
  btn: { 
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 8
  },
  deleteBtn: {
    backgroundColor: '#f44336'
  },
  playBtn: {
    backgroundColor: '#4CAF50'
  },
  playingBtn: {
    backgroundColor: '#ff9800'
  },
  emptyContainer: {
    alignItems: 'center',
    paddingVertical: 40,
    paddingHorizontal: 20
  },
  emptySubtext: {
    fontSize: 18,
    fontWeight: '600',
    color: '#666',
    marginBottom: 8,
    marginTop: 16
  },
  emptyHint: {
    fontSize: 14,
    color: '#999',
    textAlign: 'center'
  }
});