import React from 'react';
import { View, Text, TouchableOpacity, FlatList, StyleSheet } from 'react-native';

export default function RecordingList({ 
  data = [], 
  onPlay = () => {}, 
  onDelete = () => {}, 
  currentPlayingUri = null 
}) {
  const formatFileSize = (bytes) => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
  };

  const formatDate = (dateString) => {
    const date = new Date(dateString);
    return date.toLocaleDateString() + ' ' + date.toLocaleTimeString([], { 
      hour: '2-digit', 
      minute: '2-digit' 
    });
  };

  const formatDuration = (milliseconds) => {
    if (!milliseconds) return '0:00';
    const totalSeconds = Math.floor(milliseconds / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${minutes}:${seconds.toString().padStart(2, '0')}`;
  };

  const renderRecordingItem = ({ item, index }) => {
    const isPlaying = currentPlayingUri === item.uri;
    
    return (
      <View style={[styles.recordingItem, isPlaying && styles.playingItem]}>
        <View style={styles.recordingInfo}>
          <Text style={styles.recordingName} numberOfLines={2}>
            {item.name}
          </Text>
          <View style={styles.recordingMeta}>
            <Text style={styles.metaText}>
              📅 {formatDate(item.dateCreated)}
            </Text>
            <Text style={styles.metaText}>
              📁 {formatFileSize(item.size)}
            </Text>
            {item.duration > 0 && (
              <Text style={styles.metaText}>
                ⏱️ {formatDuration(item.duration)}
              </Text>
            )}
          </View>
        </View>
        
        <View style={styles.recordingActions}>
          <TouchableOpacity
            style={[
              styles.actionBtn,
              styles.playBtn,
              isPlaying && styles.playingBtn
            ]}
            onPress={() => onPlay(item)}
          >
            <Text style={styles.actionBtnText}>
              {isPlaying ? '🎵 Playing' : '▶️ Play'}
            </Text>
          </TouchableOpacity>
          
          <TouchableOpacity
            style={[styles.actionBtn, styles.deleteBtn]}
            onPress={() => onDelete(item)}
          >
            <Text style={styles.actionBtnText}>🗑️ Delete</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  const renderEmptyState = () => (
    <View style={styles.emptyState}>
      <Text style={styles.emptyStateIcon}>🎤</Text>
      <Text style={styles.emptyStateTitle}>No Recordings Yet</Text>
      <Text style={styles.emptyStateText}>
        Tap the Record button to create your first audio recording
      </Text>
    </View>
  );

  if (!data || data.length === 0) {
    return renderEmptyState();
  }

  return (
    <FlatList
      data={data}
      keyExtractor={(item) => item.id}
      renderItem={renderRecordingItem}
      contentContainerStyle={styles.listContainer}
      showsVerticalScrollIndicator={false}
      ItemSeparatorComponent={() => <View style={styles.separator} />}
    />
  );
}

const styles = StyleSheet.create({
  listContainer: {
    paddingBottom: 16,
  },
  recordingItem: {
    backgroundColor: '#fff',
    padding: 16,
    borderRadius: 12,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
  },
  playingItem: {
    borderLeftWidth: 4,
    borderLeftColor: '#4CAF50',
    backgroundColor: '#f8fff8',
  },
  recordingInfo: {
    flex: 1,
    marginBottom: 12,
  },
  recordingName: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 8,
  },
  recordingMeta: {
    flexDirection: 'column',
    gap: 4,
  },
  metaText: {
    fontSize: 12,
    color: '#666',
    marginBottom: 2,
  },
  recordingActions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
  },
  actionBtn: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  playBtn: {
    backgroundColor: '#4CAF50',
  },
  playingBtn: {
    backgroundColor: '#45a049',
  },
  deleteBtn: {
    backgroundColor: '#dc3545',
  },
  actionBtnText: {
    color: '#fff',
    fontWeight: 'bold',
    fontSize: 14,
  },
  separator: {
    height: 12,
  },
  emptyState: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 60,
    paddingHorizontal: 32,
  },
  emptyStateIcon: {
    fontSize: 64,
    marginBottom: 16,
  },
  emptyStateTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 8,
    textAlign: 'center',
  },
  emptyStateText: {
    fontSize: 16,
    color: '#666',
    textAlign: 'center',
    lineHeight: 22,
  },
});