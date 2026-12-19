\set ON_ERROR_STOP on

BEGIN;

INSERT INTO games (
  id, name, min_players, max_players, min_play_time, max_play_time,
  weight, genres, description, source_url
) VALUES
  (
    'the-secret-neighbor', 'The Secret Neighbor', 5, 10, 15, 30, 1.0, ARRAY['party', 'hidden-role', 'deduction', 'bluffing'],
    'Game ẩn vai suy luận: mọi người tìm ra kẻ mạo danh/hàng xóm bí mật thông qua việc đặt câu hỏi, quan sát hành vi và bỏ phiếu loại bỏ trước khi mục tiêu bị lộ.',
    'https://boardgamegeek.com/geeksearch.php?action=search&objecttype=boardgame&q=The%20Secret%20Neighbor'
  ),
  (
    'evil-dead-2-1', 'Evil Dead 2: 1%', 2, 6, 15, 30, 1.0, ARRAY['party', 'bluffing', 'competitive', 'casual'],
    'Game tiệc tùng bluffing nhanh: người chơi tìm cách giữ lại thẻ bài an toàn và đánh lừa đối thủ để tránh trở thành kẻ nắm giữ lá bài xui xẻo cuối cùng.',
    'https://boardgamegeek.com/geeksearch.php?action=search&objecttype=boardgame&q=Evil%20Dead%202%3A%201%25'
  ),
  (
    'tada', 'Tada', 2, 6, 10, 20, 1.0, ARRAY['party', 'dice', 'luck', 'competitive'],
    'Game xúc xắc may rủi nhịp độ nhanh: người chơi đổ xúc xắc và ra quyết định nhanh để giành lợi thế điểm số hoặc làm khó đối thủ.',
    'https://boardgamegeek.com/geeksearch.php?action=search&objecttype=boardgame&q=Tada'
  ),
  (
    'giraffe-raffe', 'Giraffe Raffe', 2, 5, 15, 25, 1.0, ARRAY['family', 'card', 'versus', 'competitive'],
    'Game bài gia đình đối kháng nhẹ nhàng: thu thập và ghép các bộ bài để xây dựng chú hươu cao cổ dài nhất hoặc ghi nhiều điểm hơn đối thủ.',
    'https://boardgamegeek.com/geeksearch.php?action=search&objecttype=boardgame&q=Giraffe%20Raffe'
  ),
  (
    'flip-7', 'Flip 7', 3, NULL, 15, 25, 1.03, ARRAY['family', 'card', 'luck', 'casual'],
    'Game đẩy may rủi bằng bài số: mỗi lượt chọn lật thêm lá hoặc dừng để giữ điểm; lật trúng lá trùng số thì bị loại khỏi vòng và mất điểm, ai gom đủ 7 lá khác số thì kết thúc vòng với điểm thưởng; người đạt 200 điểm trước thắng.',
    'https://boardgamegeek.com/geeksearch.php?action=search&objecttype=boardgame&q=Flip%207'
  ),
  (
    'just-one', 'Just One', 3, 7, 20, 20, 1.04, ARRAY['party', 'cooperative', 'guessing', 'association'],
    'Game hợp tác đoán từ: mỗi người viết bí mật một từ gợi ý, các gợi ý trùng nhau bị loại, rồi người đoán phải tìm ra từ bí mật; cả nhóm cùng cố đoán đúng nhiều lá nhất.',
    'http://tinyurl.com/2dxc6u52'
  ),
  (
    'the-nasty-7', 'The Nasty 7', 2, 6, 15, 20, 1.05, ARRAY['party', 'reflex', 'memory', 'casual'],
    'Game phản xạ và ghi nhớ nhịp độ nhanh: người chơi đếm số và xử lý các lá bài đặc biệt, ai phản ứng sai hoặc chậm sẽ phải ôm bài phạt.',
    'https://boardgamegeek.com/geeksearch.php?action=search&objecttype=boardgame&q=The%20Nasty%207'
  ),
  (
    'the-chameleon', 'The Chameleon', 3, 8, 15, 20, 1.05, ARRAY['party', 'cooperative', 'guessing', 'association'],
    'Game ẩn vai đoán từ: mọi người đều biết từ bí mật trên bảng chủ đề, trừ Tắc kè hoa; ai cũng nói một từ gợi ý và Tắc kè phải nói sao cho không bị lộ; cả nhóm bỏ phiếu tìm Tắc kè, nếu bị bắt thì Tắc kè vẫn có cơ hội đoán từ bí mật.',
    'https://boardgamegeek.com/geeksearch.php?action=search&objecttype=boardgame&q=The%20Chameleon'
  ),
  (
    'dead-last', 'Dead Last', 6, 12, 60, 90, 1.06, ARRAY['party', 'collecting', 'competitive', 'casual'],
    'Game tâm lý tiệc tùng: mỗi vòng cả nhóm bí mật bỏ phiếu loại một người và chia tiền thưởng; ai đọc vị đúng số đông và sống sót mới ghi được điểm.',
    'https://boardgamegeek.com/geeksearch.php?action=search&objecttype=boardgame&q=Dead%20Last'
  ),
  (
    'jungle-speed-safari', 'Jungle Speed Safari', 2, 6, 15, 15, 1.06, ARRAY['party', 'reflex', 'speed', 'casual'],
    'Biến thể chủ đề safari của Jungle Speed, game phản xạ nhanh tay: lật bài lần lượt, khi hai lá lật ra trùng nhau thì tranh nhau chộp totem, người chậm hơn phải nhận bài; ai hết bài trước thắng.',
    'https://boardgamegeek.com/geeksearch.php?action=search&objecttype=boardgame&q=Jungle%20Speed%20Safari'
  ),
  (
    'taco-pho-ca-da-tra-dao', 'Taco Phở Cá Đá Trà Đào', 2, 8, 10, 15, 1.07, ARRAY['party', 'reflex', 'speed', 'casual'],
    'Game phản xạ nhanh tay phiên bản Việt của dòng Taco Cat: lần lượt đọc theo chuỗi Taco – Phở – Cá – Đá – Trà Đào và lật bài, trùng từ với hình thì đập tay lên chồng bài, ai chậm nhất ôm hết bài.',
    'https://boardgamegeek.com/geeksearch.php?action=search&objecttype=boardgame&q=Taco%20Ph%E1%BB%9F%20C%C3%A1%20%C4%90%C3%A1%20Tr%C3%A0%20%C4%90%C3%A0o'
  ),
  (
    'the-mind', 'The Mind', 2, 4, 15, 20, 1.07, ARRAY['family', 'card', 'cooperative', 'guessing'],
    'Game hợp tác không được nói chuyện: mỗi người cầm các lá số từ 1 đến 100 và cả nhóm phải đánh bài theo thứ tự tăng dần mà không trao đổi; đánh sai thứ tự thì cả nhóm mất mạng chung.',
    'http://tinyurl.com/3awrzue4'
  ),
  (
    'battleship', 'Battleship', 2, 2, 20, 30, 1.08, ARRAY['family', 'guessing', 'competitive'],
    'Game suy luận cho hai người: giấu hạm đội của mình trên lưới tọa độ, lần lượt gọi ô để bắn vào hạm đội đối phương; ai đánh chìm hết tàu của đối thủ trước thì thắng.',
    'https://boardgamegeek.com/geeksearch.php?action=search&objecttype=boardgame&q=Battleship'
  ),
  (
    'exploding-kittens', 'Exploding Kittens', 2, 5, 15, 15, 1.1, ARRAY['party', 'card', 'luck', 'casual'],
    'Game bài may rủi: lần lượt rút bài, ai rút trúng lá Mèo Nổ mà không có lá Gỡ Bom thì bị loại; dùng các lá hành động để né, xáo bài hoặc gây khó cho người khác; người sống sót cuối cùng thắng.',
    'https://tinyurl.com/y2csum6v'
  ),
  (
    'exploding-kittens-good-vs-evil', 'Exploding Kittens: Good Vs Evil', 2, 5, 15, 15, 1.1, ARRAY['party', 'card', 'luck', 'casual'],
    'Phiên bản độc lập của Exploding Kittens: luật rút bài tránh Mèo Nổ được giữ nguyên, kèm bộ thẻ và chủ đề riêng.',
    'https://tinyurl.com/3vx7rz4e'
  ),
  (
    'exploding-kittens-nsfw-edition', 'Exploding Kittens: NSFW Edition', 2, 5, 15, 15, 1.1, ARRAY['party', 'card', 'luck', 'casual'],
    'Phiên bản dành cho người lớn của Exploding Kittens: vẫn rút bài tránh Mèo Nổ và người sống sót cuối cùng thắng, nhưng nội dung thẻ là 18+.',
    'https://tinyurl.com/4dc9k3tn'
  ),
  (
    'muse', 'Muse', 2, 12, 30, 30, 1.11, ARRAY['party', 'cooperative', 'guessing', 'association'],
    'Game hợp tác đoán tranh theo đội: mỗi đội chọn một lá kiệt tác và một lá gợi ý thử thách để dẫn dắt đồng đội đoán đúng bức tranh mục tiêu giữa nhiều lựa chọn.',
    'https://boardgamegeek.com/geeksearch.php?action=search&objecttype=boardgame&q=Muse'
  ),
  (
    'rumble-in-the-dungeon', 'Rumble In The Dungeon', 3, 6, 15, 30, 1.11, ARRAY['party', 'bluffing', 'competitive', 'survival'],
    'Game ẩn vai vui nhộn trong hầm ngục: ai cũng có hai nhân vật bí mật, mỗi lượt di chuyển hoặc loại bỏ bất kỳ nhân vật nào để nhân vật của mình sống sót và thoát ra với kho báu.',
    'https://boardgamegeek.com/geeksearch.php?action=search&objecttype=boardgame&q=Rumble%20In%20The%20Dungeon'
  ),
  (
    'insider', 'Insider', 4, 8, 15, 15, 1.11, ARRAY['party', 'hidden-role', 'bluffing', 'casual'],
    'Game ẩn vai: Master biết từ bí mật và chỉ trả lời có/không, cả nhóm đặt câu hỏi để đoán; trong nhóm có một Insider cũng biết từ và âm thầm dẫn dắt, đoán đúng rồi thì cả nhóm bỏ phiếu tìm ra Insider.',
    'https://boardgamegeek.com/geeksearch.php?action=search&objecttype=boardgame&q=Insider'
  ),
  (
    'incan-gold', 'Incan Gold', 3, 8, 30, 30, 1.11, ARRAY['party', 'card', 'luck', 'competitive'],
    'Game đẩy may rủi: cả nhóm cùng thám hiểm đền Inca, mỗi lượt lật một lá và chọn ở lại hay rút về; gặp hai bẫy cùng loại thì những ai còn ở trong đền mất hết báu vật đang cầm; ai cất được nhiều báu vật nhất sau 5 chuyến thám hiểm thắng.',
    'http://tinyurl.com/2s6z3est'
  ),
  (
    'uno', 'UNO', 2, 10, 15, 30, 1.11, ARRAY['party', 'card', 'luck', 'casual'],
    'Game bài kinh điển: đánh lá cùng màu hoặc cùng số/ký hiệu với lá trên bàn, dùng lá chức năng để chặn, đảo chiều hoặc bắt người khác rút bài; hô ''UNO'' khi còn một lá, ai hết bài trước thắng.',
    'https://tinyurl.com/bdfy5d45'
  ),
  (
    'uno-party', 'Uno Party', 2, 10, 20, 45, 1.11, ARRAY['party', 'card', 'luck', 'casual'],
    'Phiên bản UNO dành cho nhóm đông, luật nền tảng vẫn là đánh hết bài trên tay trước để thắng.',
    'https://boardgamegeek.com/geeksearch.php?action=search&objecttype=boardgame&q=UNO%20Party'
  ),
  (
    'hit-extreme', 'Hit! Extreme', 2, 5, 15, 20, 1.11, ARRAY['family', 'card', 'luck', 'multi-use'],
    'Game bài đẩy may rủi: mỗi lượt rút thêm lá để cộng điểm hoặc dừng lại để giữ điểm, nhưng rút trúng lá trùng màu/giá trị sẽ bị loại khỏi vòng.',
    'https://boardgamegeek.com/geeksearch.php?action=search&objecttype=boardgame&q=Hit%21%20Extreme'
  ),
  (
    'a-fake-artist-goes-to-new-york', 'A Fake Artist Goes To New York', 5, 10, 20, 20, 1.12, ARRAY['party', 'guessing', 'association', 'hidden-role'],
    'Game vẽ và suy luận: mọi người lần lượt vẽ từng nét lên cùng một bức tranh theo chủ đề, trừ Họa sĩ giả không biết chủ đề; cả nhóm bỏ phiếu tìm họa sĩ giả, nếu bị bắt thì họa sĩ giả vẫn có thể đoán đúng chủ đề để thắng.',
    'https://tinyurl.com/394pftyp'
  ),
  (
    'love-letter', 'Love Letter', 2, 6, 20, 20, 1.12, ARRAY['party', 'deduction', 'bluffing', 'competitive'],
    'Game bài nhỏ gọn: mỗi lượt rút một lá và đánh một lá với hiệu ứng riêng để đoán hoặc loại đối thủ; cuối vòng ai giữ lá số cao nhất (hoặc là người cuối còn lại) thắng vòng và nhận tim, thu đủ tim thì chiến thắng.',
    'https://boardgamegeek.com/geeksearch.php?action=search&objecttype=boardgame&q=Love%20Letter'
  ),
  (
    'skull', 'Skull', 3, 6, 15, 45, 1.12, ARRAY['family', 'bluffing', 'competitive', 'casual'],
    'Game bluff: mỗi người úp các đĩa hoa hồng và một đĩa đầu lâu, rồi đấu giá xem mình lật được bao nhiêu đĩa hoa hồng mà không dính đầu lâu; thách đấu thành công hai lần thì thắng.',
    'https://boardgamegeek.com/geeksearch.php?action=search&objecttype=boardgame&q=Skull'
  ),
  (
    'princess-jing', 'Princess Jing', 2, 2, 15, 20, 1.14, ARRAY['abstract', 'deployment', 'deduction', 'logic'],
    'Game suy luận đối kháng 2 người: mỗi bên điều khiển đội hình gồm công chúa thật và các người hầu đóng giả để đưa công chúa thật của mình sang bên kia bàn cờ hoặc tìm ra công chúa đối thủ.',
    'http://tinyurl.com/5nvs4tek'
  ),
  (
    'don-t-mess-with-cthulhu-deluxe', 'Don''t Mess With Cthulhu Deluxe', 4, 8, 15, 15, 1.14, ARRAY['party', 'hidden-role', 'bluffing', 'casual'],
    'Game ẩn vai bluffing: phe Điều Tra viên tìm cách mở đủ các dấu phong ấn an toàn, trong khi phe Giáo Phái nói dối để đánh lừa họ mở trúng Cthulhu.',
    'https://tinyurl.com/4jbda3dt'
  ),
  (
    'ghost-blitz', 'Ghost Blitz', 2, 8, 20, 20, 1.14, ARRAY['party', 'reflex', 'speed', 'casual'],
    'Game phản xạ nhanh tay: lật thẻ hình các vật, nếu thẻ có vật đúng màu của nó thì chộp vật đó, nếu không thì chộp vật không xuất hiện trên thẻ cả về hình lẫn màu; ai thu nhiều thẻ nhất thắng.',
    'https://tinyurl.com/ycytvtew'
  ),
  (
    'kakerlakenpoker-royal', 'Kakerlakenpoker Royal', 2, 6, 20, 25, 1.14, ARRAY['family', 'bluffing', 'luck', 'competitive'],
    'Game bluff: chuyền bài úp cho người khác và tuyên bố tên con vật trên lá bài (có thể nói dối); người nhận đoán thật hay giả hoặc nhìn rồi chuyền tiếp; ai gom đủ bốn lá cùng loại thì thua. Bản Royal là phiên bản mở rộng của trò Cockroach Poker.',
    'https://boardgamegeek.com/geeksearch.php?action=search&objecttype=boardgame&q=Cockroach%20Poker%20Royal'
  ),
  (
    'heuschrecken-poker', 'Heuschrecken Poker', 2, 4, 20, 30, 1.14, ARRAY['family', 'card', 'collecting', 'competitive'],
    'Game bài gia đình thu thập và đánh lừa nhẹ nhàng: người chơi chọn lá bài phù hợp để giành điểm hoặc né các lá bị phạt điểm.',
    'https://boardgamegeek.com/geeksearch.php?action=search&objecttype=boardgame&q=Heuschrecken%20Poker'
  ),
  (
    'pick-omino', 'Pick-omino', 2, 7, 20, 30, 1.15, ARRAY['party', 'dice', 'luck', 'casual'],
    'Game xí ngầu: tung 8 xúc xắc, mỗi lượt chọn một mặt để giữ lại và cộng tổng, rồi lấy quân domino có số tương ứng (hoặc cướp quân của người khác); mỗi quân có số sâu tính điểm, ai nhiều sâu nhất cuối game thắng.',
    'http://tinyurl.com/5xxb4mfy'
  ),
  (
    'cheating-moth', 'Cheating Moth', 3, 5, 15, 25, 1.15, ARRAY['family', 'card', 'luck', 'casual'],
    'Game bài vui nhộn nơi việc ăn gian là hợp lệ: người chơi tìm cách đánh hết bài trên tay, thậm chí lén giấu bài khi Bảo Bọ (Guard Bug) không nhìn thấy.',
    'https://boardgamegeek.com/geeksearch.php?action=search&objecttype=boardgame&q=Cheating%20Moth'
  ),
  (
    'stella', 'Stella', 3, 6, 30, 30, 1.16, ARRAY['party', 'guessing', 'association', 'competitive'],
    'Game đoán tranh và liên tưởng trong vũ trụ Dixit: mọi người bí mật đánh dấu những bức tranh khớp với từ khóa chung; trùng với ít người thì ghi điểm cao, trùng sai sẽ mất điểm.',
    'https://tinyurl.com/pk58uwye'
  ),
  (
    'werewords', 'Werewords', 4, 10, 10, 10, 1.16, ARRAY['party', 'hidden-role', 'deduction', 'bluffing'],
    'Game ẩn vai: Thị trưởng biết từ bí mật và chỉ trả lời bằng thẻ có/không; dân làng đoán từ trước khi hết giờ, còn Ma sói âm thầm cản trở; đoán đúng thì Ma sói vẫn còn cơ hội tìm ra Tiên tri để lật kèo.',
    'https://boardgamegeek.com/geeksearch.php?action=search&objecttype=boardgame&q=Werewords'
  ),
  (
    'what-the-fish', 'What the fish?', 2, 6, 15, 20, 1.17, ARRAY['party', 'reflex', 'speed', 'casual'],
    'Game phản xạ và quan sát nhanh: người chơi tìm và chộp đúng lá bài phù hợp với điều kiện đang xuất hiện trên bàn nhanh hơn đối thủ.',
    'https://boardgamegeek.com/geeksearch.php?action=search&objecttype=boardgame&q=What%20the%20fish%3F'
  ),
  (
    'dixit-odyssey', 'Dixit Odyssey', 3, 12, 30, 30, 1.17, ARRAY['party', 'guessing', 'association', 'competitive'],
    'Game kể chuyện qua tranh: người kể chọn một lá tranh và đưa ra gợi ý, những người còn lại chọn tranh của mình khớp nhất rồi cùng bỏ phiếu tìm tranh gốc; gợi ý vừa đủ mơ hồ thì được điểm. Bản Odyssey hỗ trợ tới 12 người.',
    'https://boardgamegeek.com/geeksearch.php?action=search&objecttype=boardgame&q=Dixit%20Odyssey'
  ),
  (
    'co-ca-ngua-cardgame', 'Cờ cá ngựa (Cardgame)', 2, 5, 20, 30, 1.17, ARRAY['family', 'dice', 'luck', 'casual'],
    'Phiên bản bài của trò Cờ Cá Ngựa truyền thống: dùng các lá bài hành động thay cho xúc xắc thuần túy để đưa ngựa về chuồng và đá ngựa đối thủ.',
    'https://boardgamegeek.com/geeksearch.php?action=search&objecttype=boardgame&q=C%E1%BB%9D%20c%C3%A1%20ng%E1%BB%B1a%20%28Cardgame%29'
  ),
  (
    'crossfire', 'Crossfire', 5, 10, 3, 10, 1.17, ARRAY['party', 'hidden-role', 'deduction', 'bluffing'],
    'Game ẩn vai bắn tỉa nhịp độ nhanh: các vai trò bị tráo đổi bí mật trong vòng chơi, mọi người phải suy luận ai đang bảo vệ VIP và ai là sát thủ trước khi đồng loạt nổ súng.',
    'https://boardgamegeek.com/geeksearch.php?action=search&objecttype=boardgame&q=Crossfire'
  ),
  (
    'nox', 'Nox', 2, 6, 15, 20, 1.18, ARRAY['family', 'card', 'competitive', 'casual'],
    'Game bài gia đình nhanh gọn: người chơi xếp các lá bài theo màu sắc để tạo bộ điểm cao hoặc chặn không cho đối thủ hoàn thành hàng bài.',
    'https://boardgamegeek.com/geeksearch.php?action=search&objecttype=boardgame&q=Nox'
  ),
  (
    'when-i-dream', 'When I dream', 5, 11, 30, 30, 1.19, ARRAY['party', 'guessing', 'hidden-role', 'competitive'],
    'Game đoán từ qua giấc mơ: người mơ nhắm mắt, những người khác thì thầm từng từ gợi ý để người mơ đoán thẻ; trong nhóm có người giúp và người phá nên người mơ phải đoán xem ai đáng tin.',
    'https://boardgamegeek.com/geeksearch.php?action=search&objecttype=boardgame&q=When%20I%20Dream'
  ),
  (
    'dixit-disney', 'Dixit Disney', 3, 6, 30, 30, 1.19, ARRAY['party', 'guessing', 'association', 'competitive'],
    'Phiên bản Dixit với tranh chủ đề Disney: người kể đưa gợi ý cho một lá tranh, những người khác chọn tranh khớp nhất rồi bỏ phiếu tìm tranh gốc.',
    'https://boardgamegeek.com/geeksearch.php?action=search&objecttype=boardgame&q=Dixit%20Disney'
  ),
  (
    'side-effects', 'Side Effects', 3, 8, 15, 30, 1.19, ARRAY['party', 'card', 'luck', 'competitive'],
    'Game bài tiệc tùng châm biếm: mỗi người phải chữa hết các chứng bệnh của mình bằng thuốc trước đối thủ, nhưng thuốc lại gây ra nhiều tác dụng phụ bất lợi.',
    'https://tinyurl.com/7khkh9r4'
  ),
  (
    'one-key', 'One Key', 2, 6, 20, 20, 1.19, ARRAY['party', 'guessing', 'association', 'cooperative'],
    'Game hợp tác đoán hình: người dẫn đường lần lượt xếp các manh mối màu xanh, vàng, đỏ để đồng đội loại dần và chỉ ra đúng bức tranh chìa khóa duy nhất.',
    'http://tinyurl.com/4v77rhx7'
  ),
  (
    'coyote', 'Coyote', 3, 8, 20, 20, 1.2, ARRAY['party', 'bluffing', 'luck', 'competitive'],
    'Game bluff: mỗi người cầm một lá bài số hướng ra ngoài để người khác thấy mà mình không thấy, lần lượt hô tổng số tối thiểu cho rằng có trên bàn hoặc hô ''Coyote'' để vạch mặt; ai hô sai thì mất mạng.',
    'https://boardgamegeek.com/geeksearch.php?action=search&objecttype=boardgame&q=Coyote'
  ),
  (
    'an-y-hong', 'Ăn Ý (hồng)', 4, 8, 15, 30, 1.2, ARRAY['party', 'cooperative', 'guessing', 'association'],
    'Game hợp tác đoán từ/liên tưởng tiếng Việt (bản Hồng): các người chơi cùng đưa ra gợi ý hoặc chọn đáp án sao cho ăn ý với nhau mà không trao đổi trực tiếp.',
    'https://boardgamegeek.com/geeksearch.php?action=search&objecttype=boardgame&q=%C4%82n%20%C3%9D%20%28h%E1%BB%93ng%29'
  ),
  (
    'an-y-vang', 'Ăn Ý (vàng)', 4, 8, 15, 30, 1.2, ARRAY['party', 'cooperative', 'guessing', 'association'],
    'Game hợp tác đoán từ/liên tưởng tiếng Việt (bản Vàng): luật chơi tương tự bản Hồng với bộ chủ đề và thẻ từ vựng riêng để mở rộng hoặc chơi độc lập.',
    'https://boardgamegeek.com/geeksearch.php?action=search&objecttype=boardgame&q=%C4%82n%20%C3%9D%20%28v%C3%A0ng%29'
  ),
  (
    'cheese-master', 'Cheese Master', 2, 8, 15, 20, 1.2, ARRAY['party', 'reflex', 'speed', 'casual'],
    'Game phản xạ nhanh tay: người chơi quan sát và chộp đúng các lá bài hoặc phô mai theo điều kiện xuất hiện trước đối thủ.',
    'https://boardgamegeek.com/geeksearch.php?action=search&objecttype=boardgame&q=Cheese%20Master'
  ),
  (
    'million-dollar-script', 'Million Dollar Script', 3, 10, 30, 45, 1.2, ARRAY['party', 'card', 'storytelling', 'association'],
    'Game kể chuyện sáng tạo theo nhóm: các người chơi tự dựng kịch bản phim Hollywood từ những thẻ ý tưởng rồi thuyết trình để giành phiếu bầu và ngân sách đầu tư.',
    'https://tinyurl.com/45e5whm9'
  ),
  (
    'con-cam', 'Con Cám', 5, 10, 15, 30, 1.2, ARRAY['party', 'deduction', 'bluffing', 'competitive'],
    'Game tiệc tùng suy luận và bluffing lấy cảm hứng từ truyện cổ tích Việt Nam: người chơi dùng lá bài và lời nói để che giấu vai trò và loại đối thủ.',
    'https://boardgamegeek.com/geeksearch.php?action=search&objecttype=boardgame&q=Con%20C%C3%A1m'
  )
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  min_players = EXCLUDED.min_players,
  max_players = EXCLUDED.max_players,
  min_play_time = EXCLUDED.min_play_time,
  max_play_time = EXCLUDED.max_play_time,
  weight = EXCLUDED.weight,
  genres = EXCLUDED.genres,
  description = EXCLUDED.description,
  source_url = EXCLUDED.source_url,
  updated_at = now();

COMMIT;
