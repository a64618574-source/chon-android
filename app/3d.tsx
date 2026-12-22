import React, { useEffect, useMemo, useState } from "react";
import { router, useLocalSearchParams } from "expo-router";
import { Pressable, Text, View, useWindowDimensions } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import Svg, { Polygon } from "react-native-svg";
import { getProjectDrawing } from "@/lib/drawings";
import { getProjectOpenings } from "@/lib/openings";
import { getProjectFurniture } from "@/lib/furniture";
import { getProjectFloors } from "@/lib/floors";
import { getProjectSystems, getProjectSystemRoutes } from "@/lib/systems";
import { buildModel3D, type Point3D } from "@/lib/model3d";

function darken(hex: string, amount: number) {
  const clean=hex.replace("#","");
  if(clean.length!==6) return hex;
  const values=[0,2,4].map(i=>Math.max(0,Math.round(parseInt(clean.slice(i,i+2),16)*(1-amount))));
  return "#"+values.map(v=>v.toString(16).padStart(2,"0")).join("");
}

export default function Model3DScreen() {
  const { projectId, floorId } = useLocalSearchParams<{projectId?:string;floorId?:string}>();
  const activeProjectId=typeof projectId==="string"?projectId:"";
  const activeFloorId=typeof floorId==="string"?floorId:"ground";
  const {width:windowWidth}=useWindowDimensions();
  const [source,setSource]=useState<Parameters<typeof buildModel3D>[0]|null>(null);
  const [wallHeight,setWallHeight]=useState(2.8);
  const [wallThickness,setWallThickness]=useState(0.15);
  const model=useMemo(()=>source?buildModel3D({...source,wallHeightMeters:wallHeight,wallThicknessMeters:wallThickness}):null,[source,wallHeight,wallThickness]);
  const [floorName,setFloorName]=useState("الطابق");
  const [yaw,setYaw]=useState(-35);
  const [zoom,setZoom]=useState(1);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState("");

  useEffect(()=>{
    let alive=true;
    async function load(){
      try{
        if(!activeProjectId) throw new Error("لم يتم تحديد المشروع.");
        const [drawing,openings,furniture,floors,systems,systemRoutes]=await Promise.all([
          getProjectDrawing(activeProjectId,activeFloorId),
          getProjectOpenings(activeProjectId,activeFloorId),
          getProjectFurniture(activeProjectId,activeFloorId),
          getProjectFloors(activeProjectId),
          getProjectSystems(activeProjectId,activeFloorId),
          getProjectSystemRoutes(activeProjectId,activeFloorId),
        ]);
        const floor=floors.find(item=>item.id===activeFloorId)??floors[0];
        const sceneInput={walls:drawing.walls,openings,furniture,systems,systemRoutes,floorElevationMeters:floor?.elevationMeters??0};
        if(!alive)return;
        setFloorName(floor?.name??"الطابق");
        setSource(sceneInput);
      }catch(cause){
        if(alive)setError(cause instanceof Error?cause.message:"تعذّر إنشاء النموذج ثلاثي الأبعاد.");
      }finally{if(alive)setLoading(false);}
    }
    void load();
    return()=>{alive=false;};
  },[activeProjectId,activeFloorId]);

  const drawing=useMemo(()=>{
    if(!model)return null;
    const radians=yaw*Math.PI/180;
    const project=(p:Point3D)=>{
      const x=p.x*Math.cos(radians)-p.y*Math.sin(radians);
      const y=p.x*Math.sin(radians)+p.y*Math.cos(radians);
      return {x:(x-y)*0.8660254,y:(x+y)*0.5-p.z*1.15};
    };
    const projected=model.faces.flatMap(face=>face.points.map(project));
    if(!projected.length)return null;
    const minX=Math.min(...projected.map(p=>p.x)),maxX=Math.max(...projected.map(p=>p.x));
    const minY=Math.min(...projected.map(p=>p.y)),maxY=Math.max(...projected.map(p=>p.y));
    const viewWidth=Math.max(1,windowWidth-32),viewHeight=440;
    const scale=Math.min((viewWidth-64)/Math.max(1,maxX-minX),(viewHeight-80)/Math.max(1,maxY-minY))*zoom;
    const offsetX=(viewWidth-(maxX-minX)*scale)/2-minX*scale;
    const offsetY=(viewHeight-(maxY-minY)*scale)/2-minY*scale;
    return {
      width:viewWidth,height:viewHeight,
      faces:model.faces.map(face=>({
        id:face.id,kind:face.kind,
        points:face.points.map(p=>{const q=project(p);return `${(q.x*scale+offsetX).toFixed(1)},${(q.y*scale+offsetY).toFixed(1)}`;}).join(" "),
        fill:face.id.endsWith("face-0")?face.color:darken(face.color,face.id.endsWith("face-1")?0.16:0.3),
      })),
    };
  },[model,yaw,zoom,windowWidth]);

  return (
    <View className="flex-1 bg-[#080d14] px-4 pt-3">
      <View className="mb-4 flex-row items-center justify-between">
        <Pressable onPress={()=>router.back()} className="h-10 w-10 items-center justify-center rounded-xl border border-[#243448] bg-[#111a25]">
          <Ionicons name="arrow-forward" size={20} color="#eef2f7"/>
        </Pressable>
        <View className="flex-1 items-end px-3">
          <Text className="text-xs font-bold tracking-[3px] text-[#35d0e6]">ARCHON • 3D</Text>
          <Text className="mt-1 text-lg font-bold text-[#eef2f7]">معاينة ثلاثية الأبعاد • {floorName}</Text>
        </View>
        <Ionicons name="cube-outline" size={23} color="#35d0e6"/>
      </View>
      {error?<Text className="mb-3 rounded-xl border border-[#f59e7244] bg-[#f59e7215] p-3 text-xs text-[#f59e72]">{error}</Text>:null}
      <View className="overflow-hidden rounded-2xl border border-[#34465d] bg-[#0b1420]">
        {loading?<View className="h-[440px] items-center justify-center"><Text className="text-sm text-[#8b9bb0]">جارٍ بناء النموذج...</Text></View>
          :drawing&&drawing.faces.length>0?<Svg width="100%" height={440} viewBox={`0 0 ${drawing.width} ${drawing.height}`}>
            {drawing.faces.map(face=><Polygon key={face.id} points={face.points} fill={face.fill} stroke={face.kind==="wall"?"#526273":face.kind==="floor"?"#40536a":face.kind==="system"?"#f8fafc":face.kind==="route"?"#0b1420":"#25364a"} strokeWidth={face.kind==="system"?1.1:face.kind==="route"?0.35:0.8} />)}
          </Svg>
          :<View className="h-[440px] items-center justify-center px-8"><Ionicons name="cube-outline" size={48} color="#526273"/><Text className="mt-3 text-center text-sm font-bold text-[#eef2f7]">لا توجد عناصر ثلاثية الأبعاد بعد</Text><Text className="mt-2 text-center text-xs leading-5 text-[#8b9bb0]">أضف جدرانًا أو أثاثًا في محرر 2D ثم ارجع إلى هذه المعاينة.</Text></View>}
      </View>
      {source ? <View className="mt-3 flex-row gap-2">
        <View className="flex-1 rounded-xl border border-[#e8b04b55] bg-[#e8b04b12] p-3">
          <Text className="text-xs text-[#e8b04b]">الكهرباء</Text>
          <Text className="mt-1 text-lg font-bold text-[#eef2f7]">{source.systems?.filter(item=>item.system==="electrical").length ?? 0} نقطة</Text>
        </View>
        <View className="flex-1 rounded-xl border border-[#35d0e655] bg-[#35d0e612] p-3">
          <Text className="text-xs text-[#35d0e6]">السباكة</Text>
          <Text className="mt-1 text-lg font-bold text-[#eef2f7]">{source.systems?.filter(item=>item.system==="plumbing").length ?? 0} نقطة</Text>
        </View>
      </View> : null}
      {source?.systemRoutes?.length ? <View className="mt-2 flex-row gap-2">
        <View className="flex-1 rounded-xl border border-[#f5c45155] bg-[#f5c45112] p-3">
          <Text className="text-xs text-[#f5c451]">مسارات الكهرباء</Text>
          <Text className="mt-1 text-base font-bold text-[#eef2f7]">{source.systemRoutes.filter(route=>route.system==="electrical").length} مسار</Text>
        </View>
        <View className="flex-1 rounded-xl border border-[#54c7b555] bg-[#54c7b512] p-3">
          <Text className="text-xs text-[#54c7b5]">مسارات السباكة</Text>
          <Text className="mt-1 text-base font-bold text-[#eef2f7]">{source.systemRoutes.filter(route=>route.system==="plumbing").length} مسار</Text>
        </View>
      </View> : null}
      <View className="mt-3 flex-row items-center gap-2">
        <Pressable onPress={()=>setYaw(value=>value-15)} className="flex-1 flex-row items-center justify-center gap-2 rounded-xl border border-[#34465d] bg-[#162235] p-3">
          <Ionicons name="chevron-back" size={17} color="#eef2f7"/><Text className="text-xs font-bold text-[#eef2f7]">دوران يسار</Text>
        </Pressable>
        <Pressable onPress={()=>setYaw(value=>value+15)} className="flex-1 flex-row items-center justify-center gap-2 rounded-xl border border-[#34465d] bg-[#162235] p-3">
          <Ionicons name="chevron-forward" size={17} color="#eef2f7"/><Text className="text-xs font-bold text-[#eef2f7]">دوران يمين</Text>
        </Pressable>
      </View>
      <View className="mt-3 flex-row items-center gap-2">
        <Pressable accessibilityLabel="تصغير النموذج" onPress={()=>setZoom(value=>Math.max(0.6,Number((value-0.2).toFixed(1))))} disabled={zoom<=0.6} className="h-10 w-10 items-center justify-center rounded-xl border border-[#34465d] bg-[#162235] disabled:opacity-40">
          <Ionicons name="remove" size={19} color="#eef2f7"/>
        </Pressable>
        <Text className="flex-1 text-center text-xs font-bold text-[#aab8c8]">تكبير {Math.round(zoom*100)}%</Text>
        <Pressable accessibilityLabel="تكبير النموذج" onPress={()=>setZoom(value=>Math.min(2.4,Number((value+0.2).toFixed(1))))} disabled={zoom>=2.4} className="h-10 w-10 items-center justify-center rounded-xl border border-[#34465d] bg-[#162235] disabled:opacity-40">
          <Ionicons name="add" size={19} color="#eef2f7"/>
        </Pressable>
        <Pressable onPress={()=>{setZoom(1);setYaw(-35);}} className="h-10 flex-row items-center justify-center gap-1 rounded-xl border border-[#34465d] bg-[#162235] px-3">
          <Ionicons name="refresh" size={15} color="#35d0e6"/>
          <Text className="text-xs font-bold text-[#eef2f7]">إعادة ضبط</Text>
        </Pressable>
      </View>
      <View className="mt-3 rounded-xl border border-[#34465d] bg-[#111a25] p-3">
        <Text className="mb-2 text-right text-xs font-bold text-[#eef2f7]">إعدادات أبعاد النموذج</Text>
        <View className="mb-3 flex-row items-center justify-between">
          <View className="flex-row items-center gap-2">
            <Pressable accessibilityLabel="تقليل ارتفاع الجدار" onPress={()=>setWallHeight(value=>Math.max(2,Math.round((value-0.1)*10)/10))} className="h-9 w-9 items-center justify-center rounded-lg bg-[#243448]"><Ionicons name="remove" size={18} color="#eef2f7"/></Pressable>
            <Text className="w-14 text-center text-sm font-bold text-[#35d0e6]">{wallHeight.toFixed(1)} م</Text>
            <Pressable accessibilityLabel="زيادة ارتفاع الجدار" onPress={()=>setWallHeight(value=>Math.min(5,Math.round((value+0.1)*10)/10))} className="h-9 w-9 items-center justify-center rounded-lg bg-[#243448]"><Ionicons name="add" size={18} color="#eef2f7"/></Pressable>
          </View>
          <Text className="text-xs text-[#aab8c8]">ارتفاع الجدار</Text>
        </View>
        <View className="flex-row items-center justify-between">
          <View className="flex-row items-center gap-2">
            <Pressable accessibilityLabel="تقليل سماكة الجدار" onPress={()=>setWallThickness(value=>Math.max(0.08,Math.round((value-0.01)*100)/100))} className="h-9 w-9 items-center justify-center rounded-lg bg-[#243448]"><Ionicons name="remove" size={18} color="#eef2f7"/></Pressable>
            <Text className="w-14 text-center text-sm font-bold text-[#35d0e6]">{(wallThickness*100).toFixed(0)} سم</Text>
            <Pressable accessibilityLabel="زيادة سماكة الجدار" onPress={()=>setWallThickness(value=>Math.min(0.4,Math.round((value+0.01)*100)/100))} className="h-9 w-9 items-center justify-center rounded-lg bg-[#243448]"><Ionicons name="add" size={18} color="#eef2f7"/></Pressable>
          </View>
          <Text className="text-xs text-[#aab8c8]">سماكة الجدار</Text>
        </View>
      </View>
      <View className="mt-3 rounded-xl border border-[#35d0e633] bg-[#10202a] p-3">
        <Text className="text-xs leading-5 text-[#9ecbd2]">هذه معاينة هندسية أولية بإسقاط أيزومتري مع أرضية مرئية وتحكم بالتدوير والتكبير، وليست بعد محرك 3D تفاعليًا كاملًا. ارتفاع الجدار وسماكته قابلان للتعديل من الإعدادات أعلاه. فتحات الأبواب والنوافذ ممثلة كفراغات تقريبية وفق بياناتها المحفوظة.</Text>
      </View>
      <Pressable onPress={()=>router.push({pathname:"/(tabs)/studio",params:{projectId:activeProjectId,floorId:activeFloorId}})} className="mt-3 flex-row items-center justify-center gap-2 rounded-xl bg-[#35d0e6] p-4">
        <Ionicons name="pencil" size={17} color="#08121a"/><Text className="font-bold text-[#08121a]">العودة إلى محرر المخطط</Text>
      </Pressable>
    </View>
  );
}
