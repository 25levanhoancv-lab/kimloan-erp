import { changePassword, currentUser, signOut } from '../../../server/auth';
import { check, StockError } from '../../../server/stock-input';

export async function POST(request: Request) {
  try {
    const host = request.headers.get('host');
    check(host && request.headers.get('origin') === 'http://' + host,'Yêu cầu không hợp lệ.',403);
    const account=await currentUser();
    check(account,'Vui lòng đăng nhập.',401);
    const data=await request.json();
    check(typeof data.oldPassword==='string' && data.oldPassword.length<=128,'Mật khẩu hiện tại không hợp lệ.');
    check(typeof data.newPassword==='string' && data.newPassword.length>=12 && data.newPassword.length<=128,'Chọn mật khẩu từ 12 đến 128 ký tự.');
    check(data.oldPassword!==data.newPassword,'Mật khẩu mới phải khác mật khẩu hiện tại.');
    check(await changePassword(account,data.oldPassword,data.newPassword),'Mật khẩu hiện tại không đúng.',403);
    await signOut();
    return Response.json({success:true});
  } catch(error) {
    return Response.json({message:error instanceof StockError?error.message:'Không thể đổi mật khẩu.'},
      {status:error instanceof StockError?error.status:500});
  }
}
