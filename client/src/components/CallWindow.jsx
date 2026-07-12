import React, { useEffect, useRef, useState, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import { Phone, PhoneOff, Video, VideoOff, Mic, MicOff, User, Volume2, Loader2 } from 'lucide-react';

const CallWindow = ({ callState, onCloseCall }) => {
  const { user } = useAuth();
  const { socket } = useSocket();

  const [localStream, setLocalStream] = useState(null);
  const [remoteStream, setRemoteStream] = useState(null);
  const [isMuted, setIsMuted] = useState(false);
  const [isCamOff, setIsCamOff] = useState(false);
  const [callDuration, setCallDuration] = useState(0);
  const [callStatus, setCallStatus] = useState(callState.status); // 'ringing_out' | 'ringing_in' | 'connected' | 'rejected' | 'ended'

  const localVideoRef = useRef(null);
  const remoteVideoRef = useRef(null);
  const remoteAudioRef = useRef(null);
  const peerConnectionRef = useRef(null);
  const durationIntervalRef = useRef(null);
  const iceCandidatesQueueRef = useRef([]);

  const otherUser = callState.otherUser;
  const isVideoCall = callState.type === 'video';

  // Cleanup local and remote media tracks
  const cleanUpMedia = useCallback(() => {
    if (localStream) {
      localStream.getTracks().forEach((track) => track.stop());
      setLocalStream(null);
    }
    if (remoteStream) {
      remoteStream.getTracks().forEach((track) => track.stop());
      setRemoteStream(null);
    }
    if (durationIntervalRef.current) {
      clearInterval(durationIntervalRef.current);
    }
  }, [localStream, remoteStream]);

  // Handle call hangup
  const handleHangUp = useCallback(() => {
    socket?.emit('end_call', { to: otherUser._id });
    cleanUpMedia();
    if (peerConnectionRef.current) {
      peerConnectionRef.current.close();
      peerConnectionRef.current = null;
    }
    onCloseCall();
  }, [socket, otherUser._id, cleanUpMedia, onCloseCall]);

  const handleReject = useCallback(() => {
    socket?.emit('reject_call', { to: otherUser._id });
    onCloseCall();
  }, [socket, otherUser._id, onCloseCall]);

  // Create RTCPeerConnection
  const createPeerConnection = useCallback(() => {
    const pc = new RTCPeerConnection({
      iceServers: [
        { urls: 'stun:stun.l.google.com:19302' },
        // Fallback TURN relay credentials if configured in environment
        ...(import.meta.env.VITE_TURN_URL
          ? [
              {
                urls: import.meta.env.VITE_TURN_URL,
                username: import.meta.env.VITE_TURN_USERNAME,
                credential: import.meta.env.VITE_TURN_PASSWORD,
              },
            ]
          : []),
      ],
    });

    pc.onicecandidate = (event) => {
      if (event.candidate && socket && otherUser) {
        socket.emit('ice_candidate', {
          to: otherUser._id,
          candidate: event.candidate,
        });
      }
    };

    pc.ontrack = (event) => {
      if (event.streams && event.streams[0]) {
        setRemoteStream(event.streams[0]);
      }
    };

    peerConnectionRef.current = pc;
    return pc;
  }, [socket, otherUser]);

  // Start peer connection & negotiation (triggered by caller)
  const startCallNegotiation = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: isVideoCall,
        audio: true,
      });

      setLocalStream(stream);
      if (localVideoRef.current) {
        localVideoRef.current.srcObject = stream;
      }

      const pc = createPeerConnection();

      // Add local stream tracks to RTCPeerConnection
      stream.getTracks().forEach((track) => {
        pc.addTrack(track, stream);
      });

      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);

      socket.emit('call_user', {
        to: otherUser._id,
        from: user,
        signalData: offer,
        type: callState.type,
      });
    } catch (err) {
      console.error('Error starting media devices:', err);
      alert('Could not access camera/microphone');
      onCloseCall();
    }
  }, [createPeerConnection, isVideoCall, socket, otherUser, user, callState.type, onCloseCall]);

  // Accept incoming call
  const acceptCall = useCallback(async () => {
    setCallStatus('connected');
    
    // Start duration timer
    durationIntervalRef.current = setInterval(() => {
      setCallDuration((prev) => prev + 1);
    }, 1000);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: isVideoCall,
        audio: true,
      });

      setLocalStream(stream);
      if (localVideoRef.current) {
        localVideoRef.current.srcObject = stream;
      }

      const pc = createPeerConnection();

      stream.getTracks().forEach((track) => {
        pc.addTrack(track, stream);
      });

      // Apply the offer signal from caller
      await pc.setRemoteDescription(new RTCSessionDescription(callState.signalData));

      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);

      socket.emit('answer_call', {
        to: otherUser._id,
        signal: answer,
      });

      // Flush queue of ICE candidates received before remote description was set
      while (iceCandidatesQueueRef.current.length > 0) {
        const cand = iceCandidatesQueueRef.current.shift();
        await pc.addIceCandidate(new RTCIceCandidate(cand));
      }
    } catch (err) {
      console.error('Error accepting call:', err);
      handleHangUp();
    }
  }, [createPeerConnection, isVideoCall, callState.signalData, socket, otherUser._id, handleHangUp]);

  // Handle incoming sockets signaling
  useEffect(() => {
    if (!socket) return;

    if (callStatus === 'ringing_out') {
      startCallNegotiation();
    }

    const handleCallAccepted = async ({ signal }) => {
      setCallStatus('connected');
      
      // Start duration timer
      durationIntervalRef.current = setInterval(() => {
        setCallDuration((prev) => prev + 1);
      }, 1000);

      if (peerConnectionRef.current) {
        await peerConnectionRef.current.setRemoteDescription(new RTCSessionDescription(signal));
        
        // Process any queued ice candidates
        while (iceCandidatesQueueRef.current.length > 0) {
          const cand = iceCandidatesQueueRef.current.shift();
          await peerConnectionRef.current.addIceCandidate(new RTCIceCandidate(cand));
        }
      }
    };

    const handleIceCandidateReceived = async ({ candidate }) => {
      const pc = peerConnectionRef.current;
      if (pc && pc.remoteDescription && pc.remoteDescription.type) {
        await pc.addIceCandidate(new RTCIceCandidate(candidate));
      } else {
        // Queue candidates until remote description is set
        iceCandidatesQueueRef.current.push(candidate);
      }
    };

    const handleCallRejected = () => {
      setCallStatus('rejected');
      cleanUpMedia();
      setTimeout(() => onCloseCall(), 2000);
    };

    const handleCallEnded = () => {
      setCallStatus('ended');
      cleanUpMedia();
      if (peerConnectionRef.current) {
        peerConnectionRef.current.close();
        peerConnectionRef.current = null;
      }
      setTimeout(() => onCloseCall(), 2000);
    };

    socket.on('call_accepted', handleCallAccepted);
    socket.on('ice_candidate', handleIceCandidateReceived);
    socket.on('call_rejected', handleCallRejected);
    socket.on('call_ended', handleCallEnded);

    return () => {
      socket.off('call_accepted', handleCallAccepted);
      socket.off('ice_candidate', handleIceCandidateReceived);
      socket.off('call_rejected', handleCallRejected);
      socket.off('call_ended', handleCallEnded);
    };
  }, [socket, callStatus, startCallNegotiation, cleanUpMedia, onCloseCall]);

  // Bind local/remote streams to video tags
  useEffect(() => {
    if (localStream && localVideoRef.current) {
      localVideoRef.current.srcObject = localStream;
    }
  }, [localStream]);

  useEffect(() => {
    if (remoteStream) {
      if (isVideoCall) {
        if (remoteVideoRef.current) {
          remoteVideoRef.current.srcObject = remoteStream;
        }
      } else {
        if (remoteAudioRef.current) {
          remoteAudioRef.current.srcObject = remoteStream;
        }
      }
    }
  }, [remoteStream, isVideoCall]);

  const toggleMute = () => {
    if (localStream) {
      const audioTrack = localStream.getAudioTracks()[0];
      if (audioTrack) {
        audioTrack.enabled = !audioTrack.enabled;
        setIsMuted(!audioTrack.enabled);
      }
    }
  };

  const toggleCam = () => {
    if (localStream && isVideoCall) {
      const videoTrack = localStream.getVideoTracks()[0];
      if (videoTrack) {
        videoTrack.enabled = !videoTrack.enabled;
        setIsCamOff(!videoTrack.enabled);
      }
    }
  };

  const formatTimer = (secs) => {
    const mins = Math.floor(secs / 60);
    const remainder = secs % 60;
    return `${mins.toString().padStart(2, '0')}:${remainder.toString().padStart(2, '0')}`;
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col justify-between bg-slate-900 text-white p-6 md:p-12 items-center">
      {/* Top Details */}
      <div className="text-center mt-6">
        <div className="mx-auto h-20 w-20 rounded-full overflow-hidden border-2 border-slate-700 bg-slate-800 flex items-center justify-center mb-4">
          {otherUser.avatar ? (
            <img src={otherUser.avatar} alt="Avatar" className="h-full w-full object-cover" />
          ) : (
            <User className="h-10 w-10 text-slate-500" />
          )}
        </div>
        <h3 className="text-2xl font-bold">{otherUser.name}</h3>
        <p className="text-slate-400 text-sm mt-1">
          {callStatus === 'ringing_out' && 'Ringing...'}
          {callStatus === 'ringing_in' && `Incoming ${callState.type} Call...`}
          {callStatus === 'connected' && `Call Connected • ${formatTimer(callDuration)}`}
          {callStatus === 'rejected' && 'Call Declined'}
          {callStatus === 'ended' && 'Call Ended'}
        </p>
      </div>

      {/* Video Screens Area */}
      {isVideoCall && callStatus === 'connected' && (
        <div className="relative w-full max-w-2xl aspect-video rounded-2xl overflow-hidden bg-slate-950 border border-slate-800 flex items-center justify-center my-6 shadow-2xl">
          {/* Remote Video */}
          {remoteStream ? (
            <video ref={remoteVideoRef} autoPlay playsInline className="h-full w-full object-cover" />
          ) : (
            <div className="flex flex-col items-center gap-2 text-slate-500">
              <Loader2 className="h-8 w-8 animate-spin text-emerald-500" />
              <p className="text-xs">Waiting for remote video...</p>
            </div>
          )}

          {/* Local Video Picture-in-Picture */}
          <div className="absolute right-4 bottom-4 h-28 md:h-36 aspect-video rounded-xl overflow-hidden bg-slate-900 border border-slate-700 shadow-md">
            {!isCamOff ? (
              <video ref={localVideoRef} autoPlay playsInline muted className="h-full w-full object-cover" />
            ) : (
              <div className="h-full w-full flex items-center justify-center bg-slate-900">
                <VideoOff className="h-5 w-5 text-slate-500" />
              </div>
            )}
          </div>
        </div>
      )}

      {/* Voice Call Graphic (if not video) */}
      {!isVideoCall && callStatus === 'connected' && (
        <div className="flex h-36 w-36 items-center justify-center rounded-full bg-emerald-500/10 border border-emerald-500/20 my-10 animate-ring">
          <Volume2 className="h-16 w-16 text-emerald-500" />
        </div>
      )}

      {/* Ringer Animation (for incoming) */}
      {callStatus === 'ringing_in' && (
        <div className="flex h-28 w-28 items-center justify-center rounded-full bg-emerald-500/10 border border-emerald-500/20 my-10 animate-ring">
          <Phone className="h-12 w-12 text-emerald-500" />
        </div>
      )}

      {/* Actions Bar */}
      <div className="flex items-center gap-6 mb-6">
        {callStatus === 'ringing_in' ? (
          <>
            <button
              onClick={handleReject}
              className="p-5 bg-red-500 hover:bg-red-600 rounded-full text-white shadow-lg shadow-red-500/20 transition-all flex items-center justify-center"
              title="Decline"
            >
              <PhoneOff className="h-6 w-6" />
            </button>
            <button
              onClick={acceptCall}
              className="p-5 bg-emerald-500 hover:bg-emerald-600 rounded-full text-white shadow-lg shadow-emerald-500/20 transition-all flex items-center justify-center animate-ring"
              title="Accept"
            >
              <Phone className="h-6 w-6" />
            </button>
          </>
        ) : (
          <>
            {callStatus === 'connected' && (
              <>
                <button
                  onClick={toggleMute}
                  className={`p-4 rounded-full transition-colors flex items-center justify-center ${
                    isMuted ? 'bg-red-500 text-white' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                  }`}
                  title={isMuted ? 'Unmute Audio' : 'Mute Audio'}
                >
                  {isMuted ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
                </button>
                {isVideoCall && (
                  <button
                    onClick={toggleCam}
                    className={`p-4 rounded-full transition-colors flex items-center justify-center ${
                      isCamOff ? 'bg-red-500 text-white' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                    }`}
                    title={isCamOff ? 'Turn Camera On' : 'Turn Camera Off'}
                  >
                    {isCamOff ? <VideoOff className="h-5 w-5" /> : <Video className="h-5 w-5" />}
                  </button>
                )}
              </>
            )}
            <button
              onClick={handleHangUp}
              className="p-4 bg-red-500 hover:bg-red-600 rounded-full text-white shadow-lg shadow-red-500/20 transition-all flex items-center justify-center"
              title="End Call"
            >
              <PhoneOff className="h-6 w-6" />
            </button>
          </>
        )}
      </div>
      {/* Hidden audio element for WebRTC voice calls */}
      {!isVideoCall && (
        <audio ref={remoteAudioRef} autoPlay playsInline />
      )}
    </div>
  );
};

export default CallWindow;
