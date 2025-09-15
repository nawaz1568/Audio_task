import React from 'react';
import { View, Text, TouchableOpacity, FlatList, StyleSheet } from 'react-native';

export default function RecordingList({ data = [], onPlay=()=>{}, onDelete=()=>{}, currentPlayingUri=null }){
  return (
    <FlatList
      data={data}
      keyExtractor={item => item.id}
      renderItem={({item}) => (
        <View style={styles.row}>
          <View style={{ flex:1 }}>
            <Text numberOfLines={1} style={styles.name}>{item.name}</Text>
            <Text style={styles.meta}>{(item.size/1024).toFixed(1)} KB</Text>
          </View>
          <View style={{ flexDirection:'row', alignItems:'center' }}>
            <TouchableOpacity style={styles.btn} onPress={()=>onPlay(item)}>
              <Text style={{ color:'#fff' }}>{ currentPlayingUri === item.uri ? 'Playing' : 'Play' }</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.btn, { backgroundColor:'#bbb', marginLeft:8 }]} onPress={()=>onDelete(item)}>
              <Text style={{ color:'#fff' }}>Delete</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}
    />
  );
}

const styles = StyleSheet.create({
  row: { flexDirection:'row', alignItems:'center', paddingVertical:10, paddingHorizontal:8, backgroundColor:'#fff', borderRadius:8, marginBottom:8 },
  name: { fontWeight:'600' },
  meta: { color:'#666', fontSize:12, marginTop:2 },
  btn: { padding:8, backgroundColor:'#4CAF50', borderRadius:6 }
});
