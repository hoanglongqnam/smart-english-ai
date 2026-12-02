// Read-only projection. No new reward, mastery or daily completion inferred from lifetime counts.
export function engagementProjection(journey,garden){
 const missions=journey?.kind==='missions'?journey.progress:null;
 const evidence=journey?.kind==='missions'?journey.evidence:null;
 const state=garden?.ok===true?garden.state:null;
 const validDay=typeof state?.day==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(state.day);
 return {
  missions:missions?{total:missions.total,completed:missions.completed,inProgress:missions.inProgress,next:missions.next}:null,
  evidence:evidence??null,
  reading:journey?.kind==='reading'?{total:journey.total,completed:journey.completed,partial:journey.partial}:null,
  daily:validDay?{day:state.day,checkedIn:state.checkedIn===true,reviewCompleted:state.session?.completed===true,available:state.available===true}:null,
  rewards:state?{dew:state.dew,streak:state.streak,wateredDays:state.wateredDays}:null
 };
}
