import React from "react";
import UserChat from "./UserChat";

/**
 * Legacy Chat component - renders user chat interface
 * This maintains backward compatibility
 */
const Chat: React.FC = () => {
  // Simply render UserChat for desktop app
  return <UserChat />;
};

export default Chat;