import {describe,expect,it} from 'vitest'
// PLAN.md Sprint 5.8 — the file's real format and length, read from its bytes (never from the browser's Content-Type).
import {sniffAudio,mp3Duration,mp4Duration,probeDuration} from '@/lib/audio-info'

const be=(n:number)=>[(n>>>24)&255,(n>>>16)&255,(n>>>8)&255,n&255]
/** One MPEG-1 Layer III frame at 128 kbps, 44.1 kHz, stereo. */
function mp3Frame(){
  const b=new Uint8Array(417)
  b.set([0xff,0xfb,0x90,0x00],0)
  return b
}
/** An `mvhd` box (version 0) with the given timescale and duration. */
function mvhd(timescale:number,duration:number){
  const b=new Uint8Array(32)
  b.set([0x6d,0x76,0x68,0x64],0) // mvhd
  b.set([0,0,0,0],4) // version 0, flags 0
  b.set(be(timescale),16)
  b.set(be(duration),20)
  return b
}

describe('sniffAudio',()=>{
  it('recognises an ID3-tagged MP3 and a bare MPEG frame',()=>{
    const id3=new Uint8Array([0x49,0x44,0x33,4,0,0,0,0,0,0])
    expect(sniffAudio(id3)).toBe('audio/mpeg')
    expect(sniffAudio(mp3Frame())).toBe('audio/mpeg')
  })
  it('recognises an M4A by its ftyp box',()=>{
    const b=new Uint8Array(32)
    b.set([0,0,0,0x18],0)
    b.set([0x66,0x74,0x79,0x70,0x4d,0x34,0x41,0x20],4) // ftypM4A
    expect(sniffAudio(b)).toBe('audio/mp4')
  })
  it('refuses anything else, including a renamed file',()=>{
    expect(sniffAudio(new Uint8Array(64))).toBeNull()
    expect(sniffAudio(new TextEncoder().encode('%PDF-1.7'))).toBeNull()
    expect(sniffAudio(new TextEncoder().encode('<?php echo "hi"; ?>'))).toBeNull()
  })
})

describe('duration probes',()=>{
  it('reads an MP3 from its first frame and total size',()=>{
    const b=mp3Frame()
    const seconds=mp3Duration(b,b.length)
    expect(seconds).toBeGreaterThan(0)
    expect(seconds).toBeLessThan(1)
  })
  it('reads an M4A from mvhd, including a version 1 box with 64-bit time',()=>{
    expect(mp4Duration(mvhd(1000,5000))).toBeCloseTo(5)
    const b=new Uint8Array(48)
    b.set([0x6d,0x76,0x68,0x64],0)
    b[4]=1 // version 1
    b.set(be(48000),24)
    b.set(be(0),28)
    b.set(be(48000*90),32) // 90 seconds
    expect(mp4Duration(b)).toBeCloseTo(90)
  })
  it('prefers the MP4 tail (moov is usually last) and falls back to the head',()=>{
    const head=new Uint8Array(16)
    expect(probeDuration('audio/mp4',head,mvhd(1000,7000),10_000)).toBeCloseTo(7)
    expect(probeDuration('audio/mp4',mvhd(1000,9000),null,10_000)).toBeCloseTo(9)
  })
  it('returns null rather than a made-up length when the bytes do not say',()=>{
    expect(mp3Duration(new Uint8Array(4),4)).toBeNull()
    expect(mp4Duration(new Uint8Array(8))).toBeNull()
  })
})
