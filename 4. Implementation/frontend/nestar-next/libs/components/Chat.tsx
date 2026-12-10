import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Avatar, Box, Stack } from '@mui/material';
import SendIcon from '@mui/icons-material/Send';
import CloseFullscreenIcon from '@mui/icons-material/CloseFullscreen';
import MarkChatUnreadIcon from '@mui/icons-material/MarkChatUnread';
import SmartToyIcon from '@mui/icons-material/SmartToy';
import Link from 'next/link';
import { useRouter } from 'next/router';
import ScrollableFeed from 'react-scrollable-feed';
import { RippleBadge } from '../../scss/MaterialTheme/styled';
import { useReactiveVar } from '@apollo/client';
import { userVar } from '../../apollo/store';
import { Member } from '../types/member/member';
import { Messages, REACT_APP_API_URL } from '../config';
import { sweetErrorAlert } from '../sweetAlert';
import { getJwtToken } from '../auth';

const NewMessage = (type: any) => {
	if (type === 'right') {
		return (
			<Box
				component={'div'}
				flexDirection={'row'}
				style={{ display: 'flex' }}
				alignItems={'flex-end'}
				justifyContent={'flex-end'}
				sx={{ m: '10px 0px' }}
			>
				<div className={'msg_right'}></div>
			</Box>
		);
	} else {
		return (
			<Box flexDirection={'row'} style={{ display: 'flex' }} sx={{ m: '10px 0px' }} component={'div'}>
				<Avatar alt={'jonik'} src={'/img/profile/defaultUser.svg'} />
				<div className={'msg_left'}></div>
			</Box>
		);
	}
};

interface MessagePayload {
	event: string;
	text: string;
	memberData: Member | null;
	localMessage?: boolean;
}

interface AiChatMessage {
	role: 'user' | 'assistant' | 'error';
	text: string;
}

type ChatMode = 'live' | 'ai';

const PROPERTY_LINK = /(\/property\/detail\?id=[a-f0-9]{24})/gi;

/** Shows the assistant's answer and turns "/property/detail?id=..." into clickable links. */
const AiText = ({ text }: { text: string }) => (
	<>
		{text.split(PROPERTY_LINK).map((part, index) =>
			/^\/property\/detail\?id=[a-f0-9]{24}$/i.test(part) ? (
				<Link key={index} href={part} className={'ai-link'}>
					view listing
				</Link>
			) : (
				<span key={index}>{part}</span>
			),
		)}
	</>
);

interface InfoPayload {
	event: string;
	totalClients: number;
	memberData: Member | null;
	action: string;
}

const Chat = () => {
	const chatContentRef = useRef<HTMLDivElement>(null);
	const [messagesList, setMessagesList] = useState<MessagePayload[]>([]);
	const [onlineUsers, setOnlineUsers] = useState<number>(0);
	const textInput = useRef(null);
	const [messageInput, setMessageInput] = useState<string>('');
	const [open, setOpen] = useState(false);
	const [openButton, setOpenButton] = useState(false);
	const [mode, setMode] = useState<ChatMode>('live');
	const [aiMessages, setAiMessages] = useState<AiChatMessage[]>([]);
	const [aiTyping, setAiTyping] = useState<boolean>(false);
	const chatSocketRef = useRef<WebSocket | null>(null);
	const router = useRouter();
	const user = useReactiveVar(userVar);
	const authToken = getJwtToken() ?? '';

	/** LIFECYCLES **/
	useEffect(() => {
		const socketUrl = new URL(process.env.REACT_APP_API_WS ?? process.env.REACT_APP_API_URL ?? 'http://127.0.0.1:3007');
		if (socketUrl.protocol === 'http:') socketUrl.protocol = 'ws:';
		// if (socketUrl.protocol === 'https:') socketUrl.protocol = 'wss:';
		if (authToken) socketUrl.searchParams.set('token', authToken);

		const chatSocket = new WebSocket(socketUrl.toString());
		chatSocketRef.current = chatSocket;

		chatSocket.onmessage = (msg) => {
			const data = JSON.parse(msg.data);
			console.log('Websocket message:', data);
			switch (data.event) {
				case 'info': {
					const newInfo: InfoPayload = data;
					setOnlineUsers(newInfo.totalClients);
					break;
				}
				case 'getMessages': {
					const list: MessagePayload[] = data.list;
					setMessagesList(Array.isArray(list) ? list : []);
					break;
				}
				/** AI ASSISTANT (private answers, only this browser receives them) **/
				case 'aiTyping': {
					setAiTyping(true);
					break;
				}
				case 'aiMessage': {
					setAiTyping(false);
					setAiMessages((current) => [...current, { role: 'assistant', text: data.text }]);
					break;
				}
				case 'aiError': {
					setAiTyping(false);
					setAiMessages((current) => [...current, { role: 'error', text: data.text }]);
					break;
				}
				case 'message': {
					const newMessage: MessagePayload = data;
					setMessagesList((currentMessages) => {
						const pendingIndex = currentMessages.findIndex(
							(message) => message.localMessage && message.text === newMessage.text,
						);
						if (pendingIndex === -1) return [...currentMessages, newMessage];

						const senderId = String(newMessage.memberData?._id ?? '').trim();
						const currentUserId = String(user?._id ?? '').trim();
						if (!senderId) return currentMessages;
						if (senderId !== currentUserId) return [...currentMessages, newMessage];

						return currentMessages.map((message, index) =>
							index === pendingIndex ? { ...newMessage, localMessage: false } : message,
						);
					});
					break;
				}
			}
		};

		return () => {
			chatSocket.onmessage = null;
			if (chatSocket.readyState < WebSocket.CLOSING) chatSocket.close();
			if (chatSocketRef.current === chatSocket) chatSocketRef.current = null;
		};
	}, [authToken, user?._id]);

	useEffect(() => {
		const timeoutId = setTimeout(() => {
			setOpenButton(true);
		}, 100);
		return () => clearTimeout(timeoutId);
	}, []);

	useEffect(() => {
		setOpenButton(false);
	}, [router.pathname]);

	/** HANDLERS **/
	const handleOpenChat = () => {
		setOpen((prevState) => !prevState);
	};

	const getInputMessageHandler = useCallback(
		(e: any) => {
			const text = e.target.value;
			setMessageInput(text);
		},
		[messageInput],
	);

	const getKeyHandler = (e: any) => {
		try {
			if (e.key == 'Enter') {
				onClickHandler();
			}
		} catch (err: any) {
			console.log(err);
		}
	};

	const onClickHandler = () => {
		if (!messageInput) sweetErrorAlert(Messages.error4);
		else {
			const socket = chatSocketRef.current;
			if (!socket || socket.readyState !== WebSocket.OPEN) {
				sweetErrorAlert(Messages.error1);
				return;
			}
			const text = messageInput;
			if (mode === 'ai') {
				if (aiTyping) return;
				socket.send(JSON.stringify({ event: 'ai', data: text }));
				setAiMessages((current) => [...current, { role: 'user', text }]);
				setMessageInput('');
				return;
			}
			socket.send(JSON.stringify({ event: 'message', data: text }));
			setMessagesList((currentMessages) => [
				...currentMessages,
				{ event: 'message', text, memberData: null, localMessage: true },
			]);
			setMessageInput('');
		}
	};

	return (
		<Stack className="chatting">
			{openButton ? (
				<button className="chat-button" onClick={handleOpenChat}>
					{open ? <CloseFullscreenIcon /> : <MarkChatUnreadIcon />}
				</button>
			) : null}
			<Stack className={`chat-frame ${open ? 'open' : ''}`}>
				<Box className={'chat-top chat-tabs'} component={'div'}>
					<button className={`chat-tab ${mode === 'live' ? 'active' : ''}`} onClick={() => setMode('live')}>
						<span style={{ fontFamily: 'Nunito' }}>Online Chat</span>
						<RippleBadge style={{ margin: '-18px 0 0 16px' }} badgeContent={onlineUsers} />
					</button>
					<button className={`chat-tab ${mode === 'ai' ? 'active' : ''}`} onClick={() => setMode('ai')}>
						<SmartToyIcon style={{ fontSize: 20, marginRight: 6 }} />
						<span style={{ fontFamily: 'Nunito' }}>AI Assistant</span>
					</button>
				</Box>
				<Box className={'chat-content'} id="chat-content" ref={chatContentRef} component={'div'}>
					{mode === 'ai' ? (
						<ScrollableFeed>
							<Stack className={'chat-main'}>
								<Box flexDirection={'row'} style={{ display: 'flex' }} sx={{ m: '10px 0px' }} component={'div'}>
									<Avatar className={'ai-avatar'}>
										<SmartToyIcon />
									</Avatar>
									<div className={'welcome'}>
										Hi{user?.memberNick ? ` ${user.memberNick}` : ''}! I'm Nestar Assistant. Ask me about properties,
										e.g. "a 3-bed apartment in Seoul under 500k".
									</div>
								</Box>
								{aiMessages.map((ele: AiChatMessage, index: number) =>
									ele.role === 'user' ? (
										<Box
											key={index}
											component={'div'}
											flexDirection={'row'}
											style={{ display: 'flex' }}
											alignItems={'flex-end'}
											justifyContent={'flex-end'}
											sx={{ m: '10px 0px' }}
										>
											<div className={'msg-right'}>{ele.text}</div>
										</Box>
									) : (
										<Box
											key={index}
											flexDirection={'row'}
											style={{ display: 'flex' }}
											sx={{ m: '10px 0px' }}
											component={'div'}
										>
											<Avatar className={'ai-avatar'}>
												<SmartToyIcon />
											</Avatar>
											<div className={ele.role === 'error' ? 'msg-left ai-error' : 'msg-left ai-msg'}>
												<AiText text={ele.text} />
											</div>
										</Box>
									),
								)}
								{aiTyping && (
									<Box flexDirection={'row'} style={{ display: 'flex' }} sx={{ m: '10px 0px' }} component={'div'}>
										<Avatar className={'ai-avatar'}>
											<SmartToyIcon />
										</Avatar>
										<div className={'msg-left ai-typing'}>Thinking…</div>
									</Box>
								)}
							</Stack>
						</ScrollableFeed>
					) : (
						<ScrollableFeed>
							<Stack className={'chat-main'}>
								<Box flexDirection={'row'} style={{ display: 'flex' }} sx={{ m: '10px 0px' }} component={'div'}>
									<div className={'welcome'}>Welcome to Live chat!</div>
								</Box>
								{messagesList.map((ele: MessagePayload) => {
									const { text, memberData } = ele;
									const memberImage = memberData?.memberImage
										? `${REACT_APP_API_URL}/${memberData.memberImage}`
										: '/img/profile/defaultUser.svg';
									const senderId = String(memberData?._id ?? '').trim();
									const currentUserId = String(user?._id ?? '').trim();
									const isOwnMessage = ele.localMessage || (currentUserId !== '' && senderId === currentUserId);
									return isOwnMessage ? (
										<Box
											component={'div'}
											flexDirection={'row'}
											style={{ display: 'flex' }}
											alignItems={'flex-end'}
											justifyContent={'flex-end'}
											sx={{ m: '10px 0px' }}
										>
											<div className={'msg-right'}>{text}</div>
										</Box>
									) : (
										<Box flexDirection={'row'} style={{ display: 'flex' }} sx={{ m: '10px 0px' }} component={'div'}>
											<Avatar alt={'jonik'} src={memberImage} />
											<div className={'msg-left'}>{text}</div>
										</Box>
									);
								})}
							</Stack>
						</ScrollableFeed>
					)}
				</Box>
				<Box className={'chat-bott'} component={'div'}>
					<input
						type={'text'}
						name={'message'}
						className={'msg-input'}
						placeholder={mode === 'ai' ? 'Ask Nestar Assistant…' : 'Type message'}
						value={messageInput}
						onChange={getInputMessageHandler}
						onKeyDown={getKeyHandler}
					/>
					<button className={'send-msg-btn'} onClick={onClickHandler} disabled={mode === 'ai' && aiTyping}>
						<SendIcon style={{ color: '#fff' }} />
					</button>
				</Box>
			</Stack>
		</Stack>
	);
};

export default Chat;
