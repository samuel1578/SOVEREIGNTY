import {ASSISTANT_CAN_APPROVE_TRANSCRIPTS} from './config'
/** F-02 — who may approve, unapprove or replace the transcript of live content. Used by the service and the screen. */
export const canChangeLiveTranscript=(role:string)=>role==='owner'||role==='assistant'&&ASSISTANT_CAN_APPROVE_TRANSCRIPTS
