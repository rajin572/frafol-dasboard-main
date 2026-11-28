/* eslint-disable @typescript-eslint/no-explicit-any */
import { useState, useEffect } from "react";
import { Form, Input, Tooltip, Upload } from "antd";
import { BsImage } from "react-icons/bs";
import { FaFileAlt, FaTelegramPlane, FaTimes } from "react-icons/fa";
import { toast } from "sonner";
import axios from "axios";
import { selectSelectedChatUser } from "../../redux/features/conversation/conversationSlice";
import { useAppSelector } from "../../redux/hooks";
import { getBaseUrl } from "../../helpers/config/envConfig";
import { resolveMediaUrl } from "../../utils/resolveMediaUrl";
import SpinLoader from "../../ui/SpinLoader";
import { AllImages } from "../../../public/images/AllImages";
import Cookies from "js-cookie";

const ConversationSendMessage = ({ socket }: any) => {
  const token = Cookies.get("frafoldashboard_accessToken");
  const selectedConversation = useAppSelector(selectSelectedChatUser);
  const serverUrl = getBaseUrl();
  const [form] = Form.useForm();
  const [textValue, setTextValue] = useState<string | null>(null);
  const [uploadedImages, setUploadedImages] = useState<string[]>([]); // Use an array for uploaded image URLs

  // Reset on new conversation
  useEffect(() => {
    setUploadedImages([]);
    form.setFieldValue("message", "");
    setTextValue(null);
  }, [selectedConversation?.chat?._id, form]);

  // How many uploads are running (several files can be picked at once).
  const [pendingUploads, setPendingUploads] = useState(0);
  const [isSending, setIsSending] = useState(false);
  const isUploadLoading = pendingUploads > 0;

  const MAX_FILES = 5;

  const uploadImage = async (file: File) => {
    setPendingUploads((n) => n + 1);
    const formData = new FormData();
    formData.append("images", file);

    try {
      const response = await axios.post(
        `${serverUrl}/message/file-upload`,
        formData,
        {
          headers: {
            "Content-Type": "multipart/form-data",
            token: token,
          },
        }
      );

      if (response?.data?.data?.length > 0) {
        setUploadedImages((prev) => [...prev, response?.data?.data[0]]);
      }
    } catch {
      toast.error("Failed to upload image");
    }
    setPendingUploads((n) => Math.max(n - 1, 0));
  };

  const handleDeleteImage = (imageUrl: string) => {
    // Remove the image from the uploaded images list
    setUploadedImages((prev) => prev.filter((url) => url !== imageUrl));
  };

  const handleMessageSend = async (values: any) => {
    if (isSending || isUploadLoading) return;

    // Whitespace-only text is not a message.
    const text = (values?.message || "")?.trim();
    if (!text && uploadedImages.length === 0) return;

    const data: any = {
      chatId: selectedConversation?.chat?._id,
      ...(text?.length > 0 ? { text } : {}),
      ...(uploadedImages.length > 0 ? { images: uploadedImages } : {}),
    };

    if (!socket?.connected) {
      toast.error("You are not connected. Please try again in a moment.", { duration: 2000 });
      return;
    }

    setIsSending(true);
    // `timeout` makes sure the callback also runs when the server never answers, so the send
    // button cannot stay locked and the user is told the message was not sent.
    socket?.timeout(10000)?.emit("send-message", data, (err: any, res: any) => {
      setIsSending(false);
      if (!err && res?.success) {
        setUploadedImages([]); // Clear uploaded images after sending
        form.resetFields();
        setTextValue(null);
        return;
      }
      toast.error(res?.message || "Failed to send message", { duration: 2000 });
    });
  };
  return (
    <div>
      <div className="w-full">
        {/* Show uploaded images instead of file list */}
        {uploadedImages.length > 0 && (
          <div className="absolute bottom-16 left-4 flex items-center gap-2 shadow">
            {uploadedImages.map((fileUrl, index) => {
              // Function to check if the file is an image based on its URL
              const isImage = /\.(jpg|jpeg|png|gif|svg)$/i.test(fileUrl);
              const fileName = fileUrl?.split("/").pop() || "file";

              return (
                <div
                  key={index}
                  className="flex items-center gap-2 bg-white border border-gray-300 rounded relative"
                >
                  {isImage ? (
                    // Render image thumbnail if it's an image
                    <img
                      src={fileUrl ? resolveMediaUrl(fileUrl) : AllImages?.cover}
                      alt={fileName}
                      className="w-16 h-16 object-cover rounded"
                    />
                  ) : (
                    // Render icon and text for non-image files (e.g., PDF, ZIP)
                    <Tooltip title={fileName}>
                      <div className="w-16 h-16 flex flex-col gap-1 justify-center items-center bg-white rounded">
                        <FaFileAlt className="text-xl text-red-600" />
                        <span className="text-xs text-gray-600 truncate">
                          {fileName?.slice(0, 5) + "..."}
                        </span>
                      </div>
                    </Tooltip>
                  )}

                  <div className="bg-white p-1 rounded-full absolute top-0 right-0.5">
                    <FaTimes
                      className="cursor-pointer text-red-600"
                      style={{ fontSize: "12px" }}
                      onClick={() => handleDeleteImage(fileUrl)}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <Form form={form} onFinish={handleMessageSend}>
          <div className="!bg-white absolute -bottom-0 flex items-center gap-2 w-full p-1">
            <div className="flex-1 min-w-0 rounded-full bg-white border border-secondary-color px-4 py-2 flex items-center gap-3">
              <Form.Item className="flex-1 min-w-0 !p-0 !m-0" name="message">
                <Input
                  onChange={(e) => setTextValue(e.target.value)}
                  placeholder="Send your message..."
                  className="!border-none !ring-0 !outline-none !bg-transparent text-black"
                />
              </Form.Item>

              <Form.Item className="!p-0 !m-0 shrink-0" name="image">
                <Upload
                  fileList={[]}
                  multiple
                  accept=".jpg,.jpeg,.png,.gif,.zip,.pdf,.svg,.mp4,.mov,.avi,.mkv" // Accept specific file types
                  beforeUpload={(file) => {
                    const validTypes = [
                      "image/jpeg",
                      "image/png",
                      "image/gif",
                      "application/zip",
                      "application/pdf",
                      "image/svg+xml",
                      "video/mp4",
                      "video/quicktime", // for .mov
                      "video/x-msvideo", // for .avi
                      "video/x-matroska", // for .mkv
                    ];

                    // Check if the file is of a valid type
                    if (!validTypes.includes(file.type)) {
                      toast.error(
                        "Invalid file type. Please upload a valid file."
                      );
                      return Upload.LIST_IGNORE; // Ignore invalid file type
                    }

                    if (uploadedImages.length + pendingUploads >= MAX_FILES) {
                      toast.error(`You can attach up to ${MAX_FILES} files.`);
                      return Upload.LIST_IGNORE;
                    }

                    // Upload straight from here and keep antd's own list out of it. The old
                    // onChange handler fired once per status change, so every file was
                    // uploaded twice.
                    uploadImage(file);
                    return Upload.LIST_IGNORE;
                  }}
                  showUploadList={false}
                >
                  <BsImage className="cursor-pointer text-xl text-secondary-color mt-1" />
                </Upload>
              </Form.Item>
            </div>

            {isUploadLoading ? (
              <div className="shrink-0">
                <SpinLoader />
              </div>
            ) : (
              <button
                disabled={isSending || (!textValue?.trim().length && uploadedImages.length === 0)}
                className="shrink-0 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                type="submit"
              >
                <FaTelegramPlane className="text-[#F9DD40] bg-secondary-color rounded-full p-2 text-4xl" />
              </button>
            )}
          </div>
        </Form>
      </div>
    </div>
  );
};

export default ConversationSendMessage;
